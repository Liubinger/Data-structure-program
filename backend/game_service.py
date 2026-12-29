"""Authoritative game state, timing, scoring, and ranking services."""

from __future__ import annotations

import json
import logging
import math
import time
import uuid
from collections import Counter
from typing import Any

from backend import engine
from backend.api_models import GameState, HintResult, MatchResult
from backend.database import transaction
from backend.session import require_session

logger = logging.getLogger(__name__)

DIFFICULTIES = {
    "easy": {"rows": 6, "cols": 6, "tile_types": 6, "seconds": 180},
    "normal": {"rows": 8, "cols": 8, "tile_types": 8, "seconds": 240},
}


class GameError(Exception):
    def __init__(self, code: str, message: str, status_code: int = 409):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code


def _engine_call(name: str, *args: Any) -> Any:
    function = getattr(engine, name, None)
    if function is None:
        raise GameError("INTERNAL_ERROR", "游戏引擎尚未就绪", 500)
    try:
        return function(*args)
    except ValueError as exc:
        if name == "shuffle_board":
            raise GameError("SHUFFLE_FAILED", "无法生成包含可用匹配的棋盘") from exc
        raise


def _decode_board(raw: str) -> list[list[int]]:
    try:
        board = json.loads(raw)
    except (TypeError, json.JSONDecodeError) as exc:
        logger.exception("Stored board JSON is invalid")
        raise GameError("INTERNAL_ERROR", "游戏数据暂时不可用", 500) from exc
    if not isinstance(board, list) or any(not isinstance(row, list) for row in board):
        raise GameError("INTERNAL_ERROR", "游戏数据暂时不可用", 500)
    return board


def _state(row: Any, now: float) -> dict[str, Any]:
    remaining = max(0, math.ceil(row["deadline_at"] - now)) if row["status"] == "playing" else 0
    # Validate before committing, so malformed engine output cannot poison a saved game.
    return GameState.model_validate({
        "game_id": row["id"],
        "difficulty": row["difficulty"],
        "board": _decode_board(row["board_json"]),
        "score": row["score"],
        "remaining_seconds": remaining,
        "status": row["status"],
        "hints_left": row["hints_left"],
        "shuffles_left": row["shuffles_left"],
        "revision": row["revision"],
    }).model_dump()


def _expire_if_needed(connection: Any, row: Any, now: float) -> Any:
    if row["status"] == "playing" and now >= row["deadline_at"]:
        connection.execute(
            "UPDATE games SET status = 'lost', revision = revision + 1 WHERE id = ? AND status = 'playing'",
            (row["id"],),
        )
        return connection.execute("SELECT * FROM games WHERE id = ?", (row["id"],)).fetchone()
    return row


def _get_owned_game(connection: Any, session_id: str, game_id: str, now: float) -> Any:
    require_session(connection, session_id, now)
    row = connection.execute("SELECT * FROM games WHERE id = ? AND session_id = ?", (game_id, session_id)).fetchone()
    if row is None:
        raise GameError("GAME_NOT_FOUND", "游戏不存在", 404)
    return _expire_if_needed(connection, row, now)


def _require_revision(row: Any, revision: int) -> None:
    if row["revision"] != revision:
        raise GameError("REVISION_CONFLICT", "游戏状态已更新，请刷新")


def _check_position(board: list[list[int]], row: int, col: int) -> None:
    if row < 0 or col < 0 or row >= len(board) or col >= len(board[row]):
        raise GameError("INVALID_INPUT", "坐标超出棋盘范围", 400)


def _shuffle_board(board: list[list[int]]) -> list[list[int]]:
    """Check the engine boundary without implementing any rearrangement algorithm."""
    shuffled = _engine_call("shuffle_board", [row[:] for row in board])
    valid = isinstance(shuffled, list) and len(shuffled) == len(board)
    valid = valid and all(
        isinstance(new, list) and len(new) == len(old)
        and all(type(cell) is int for cell in new)
        for old, new in zip(board, shuffled)
    )
    if valid:
        before, after = [v for row in board for v in row], [v for row in shuffled for v in row]
        valid = Counter(before) == Counter(after) and all((a == 0) == (b == 0) for a, b in zip(before, after))
    if not valid or (any(v for row in shuffled for v in row) and not _engine_call("has_available_move", shuffled)):
        raise GameError("SHUFFLE_FAILED", "重排结果未保留棋盘或没有可用匹配")
    return shuffled


def _save_score(connection: Any, row: Any, nickname: str, now: float) -> None:
    elapsed = max(0, int(now - row["started_at"]))
    connection.execute(
        """INSERT INTO scores (session_id, nickname, difficulty, score, elapsed_seconds, achieved_at)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(session_id, difficulty) DO UPDATE SET
             nickname = excluded.nickname,
             score = excluded.score,
             elapsed_seconds = excluded.elapsed_seconds,
             achieved_at = excluded.achieved_at
           WHERE excluded.score > scores.score
              OR (excluded.score = scores.score AND excluded.elapsed_seconds < scores.elapsed_seconds)""",
        (row["session_id"], nickname, row["difficulty"], row["score"], elapsed, now),
    )


def create_game(session_id: str, difficulty: str) -> dict[str, Any]:
    config = DIFFICULTIES.get(difficulty)
    if config is None:
        raise GameError("INVALID_INPUT", "难度无效", 400)

    with transaction() as connection:
        now = time.time()
        require_session(connection, session_id, now)
        active = connection.execute(
            "SELECT * FROM games WHERE session_id = ? AND status = 'playing' ORDER BY started_at DESC LIMIT 1",
            (session_id,),
        ).fetchone()
        if active is not None:
            active = _expire_if_needed(connection, active, now)
            if active["status"] == "playing":
                raise GameError("ACTIVE_GAME_EXISTS", "当前已有进行中的游戏")

        board = _engine_call(
            "generate_board", config["rows"], config["cols"], config["tile_types"]
        )
        start_time = time.time()
        require_session(connection, session_id, start_time)
        game_id = f"g_{uuid.uuid4().hex}"
        connection.execute(
            """INSERT INTO games
               (id, session_id, difficulty, board_json, score, started_at, deadline_at,
                status, hints_left, shuffles_left, revision)
               VALUES (?, ?, ?, ?, 0, ?, ?, 'playing', 3, 2, 0)""",
            (
                game_id,
                session_id,
                difficulty,
                json.dumps(board, separators=(",", ":")),
                start_time,
                start_time + config["seconds"],
            ),
        )
        row = connection.execute("SELECT * FROM games WHERE id = ?", (game_id,)).fetchone()
        return _state(row, start_time)


def get_active_game(session_id: str) -> dict[str, Any] | None:
    with transaction() as connection:
        now = time.time()
        require_session(connection, session_id, now)
        row = connection.execute(
            "SELECT * FROM games WHERE session_id = ? AND status = 'playing' ORDER BY started_at DESC LIMIT 1",
            (session_id,),
        ).fetchone()
        if row is None:
            return None
        row = _expire_if_needed(connection, row, now)
        return _state(row, now) if row["status"] == "playing" else None


def get_game(session_id: str, game_id: str) -> dict[str, Any]:
    with transaction() as connection:
        now = time.time()
        row = _get_owned_game(connection, session_id, game_id, now)
        return _state(row, now)


def _prepare_match(row: Any, p1: dict[str, int], p2: dict[str, int]) -> tuple[dict[str, Any], dict[str, Any]]:
    """Call the engine on the old board; leave persistence to the transaction owner."""
    board = _decode_board(row["board_json"])
    _check_position(board, p1["row"], p1["col"])
    _check_position(board, p2["row"], p2["col"])
    first, second = (p1["row"], p1["col"]), (p2["row"], p2["col"])
    path = None
    if first != second and board[first[0]][first[1]] != 0 and board[first[0]][first[1]] == board[second[0]][second[1]]:
        path = _engine_call("find_path", board, first, second)
    result = {"matched": False, "path": None, "reshuffled": False}
    if path is None:
        return {}, result
    if path[0] != first or path[-1] != second:
        raise GameError("INTERNAL_ERROR", "引擎返回的路径端点无效", 500)

    board = _engine_call("remove_pair", board, first, second)
    status = "won" if _engine_call("is_cleared", board) else "playing"
    if status == "playing" and not _engine_call("has_available_move", board):
        board = _shuffle_board(board)
        result["reshuffled"] = True
    result.update(matched=True, path=[{"row": point[0], "col": point[1]} for point in path])
    return {
        "board_json": json.dumps(board, separators=(",", ":")),
        "score": _engine_call("calculate_score", row["score"]),
        "status": status,
    }, result


def _modify_game(
    session_id: str, game_id: str, revision: int, action: str,
    p1: dict[str, int] | None = None, p2: dict[str, int] | None = None,
) -> dict[str, Any]:
    # BEGIN IMMEDIATE serializes writers, including logout. Read time only after
    # obtaining the lock, and recheck it after engine work before accepting a move.
    with transaction() as connection:
        now = time.time()
        row = _get_owned_game(connection, session_id, game_id, now)
        if row["status"] == "playing":
            _require_revision(row, revision)
            changes: dict[str, Any] = {}
            result: dict[str, Any] = {}
            if action == "match":
                assert p1 is not None and p2 is not None
                changes, result = _prepare_match(row, p1, p2)
            elif action == "hint":
                if row["hints_left"] <= 0:
                    raise GameError("NO_HINTS", "提示次数已用完")
                pair = _engine_call("get_hint", _decode_board(row["board_json"]))
                if pair is None:
                    raise GameError("SHUFFLE_FAILED", "当前棋盘没有可用匹配")
                changes["hints_left"] = row["hints_left"] - 1
                result["pair"] = [{"row": p[0], "col": p[1]} for p in pair]
            elif action == "shuffle":
                if row["shuffles_left"] <= 0:
                    raise GameError("NO_SHUFFLES", "重排次数已用完")
                board = _shuffle_board(_decode_board(row["board_json"]))
                changes.update(
                    board_json=json.dumps(board, separators=(",", ":")),
                    shuffles_left=row["shuffles_left"] - 1,
                )
            elif action == "abandon":
                changes["status"] = "lost"
            else:
                raise ValueError("Unknown game action")

            now = time.time()
            session = require_session(connection, session_id, now)
            row = _expire_if_needed(connection, row, now)
            if row["status"] == "playing":
                if changes:
                    changes["revision"] = row["revision"] + 1
                    # Column names come exclusively from the branches above.
                    assignments = ", ".join(f"{column} = ?" for column in changes)
                    connection.execute(
                        f"UPDATE games SET {assignments} WHERE id = ?",
                        (*changes.values(), game_id),
                    )
                    row = connection.execute("SELECT * FROM games WHERE id = ?", (game_id,)).fetchone()
                    if row["status"] == "won":
                        _save_score(connection, row, session["nickname"], now)
                response = {**result, "state": _state(row, now)}
                if action == "hint":
                    return HintResult.model_validate(response).model_dump()
                if action == "match":
                    return MatchResult.model_validate(response).model_dump()
                return response
    # Raise after committing the timeout transition, even for a write request.
    raise GameError("GAME_FINISHED", "本局游戏已结束")


def match(session_id: str, game_id: str, p1: dict[str, int], p2: dict[str, int], revision: int) -> dict[str, Any]:
    return _modify_game(session_id, game_id, revision, "match", p1, p2)


def hint(session_id: str, game_id: str, revision: int) -> dict[str, Any]:
    return _modify_game(session_id, game_id, revision, "hint")


def shuffle(session_id: str, game_id: str, revision: int) -> dict[str, Any]:
    return _modify_game(session_id, game_id, revision, "shuffle")


def abandon(session_id: str, game_id: str, revision: int) -> dict[str, Any]:
    return _modify_game(session_id, game_id, revision, "abandon")


def get_ranking(difficulty: str) -> dict[str, Any]:
    if difficulty not in DIFFICULTIES:
        raise GameError("INVALID_INPUT", "难度无效", 400)
    with transaction(immediate=False) as connection:
        rows = connection.execute(
            """SELECT nickname, score, elapsed_seconds FROM scores
               WHERE difficulty = ?
               ORDER BY score DESC, elapsed_seconds ASC, achieved_at ASC, id ASC
               LIMIT 50""",
            (difficulty,),
        ).fetchall()
    return {
        "difficulty": difficulty,
        "items": [
            {
                "rank": index,
                "nickname": row["nickname"],
                "score": row["score"],
                "elapsed_seconds": row["elapsed_seconds"],
            }
            for index, row in enumerate(rows, start=1)
        ],
    }
