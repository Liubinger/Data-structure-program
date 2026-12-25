"""Authoritative game state, timing, scoring, and ranking services."""

from __future__ import annotations

import json
import logging
import math
import time
import uuid
from typing import Any

from backend import engine
from backend.database import transaction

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
    return {
        "game_id": row["id"],
        "difficulty": row["difficulty"],
        "board": _decode_board(row["board_json"]),
        "score": row["score"],
        "remaining_seconds": remaining,
        "status": row["status"],
        "hints_left": row["hints_left"],
        "shuffles_left": row["shuffles_left"],
        "revision": row["revision"],
    }


def _expire_if_needed(connection: Any, row: Any, now: float) -> Any:
    if row["status"] == "playing" and now >= row["deadline_at"]:
        connection.execute(
            "UPDATE games SET status = 'lost', revision = revision + 1 WHERE id = ? AND status = 'playing'",
            (row["id"],),
        )
        return connection.execute("SELECT * FROM games WHERE id = ?", (row["id"],)).fetchone()
    return row


def _get_owned_game(connection: Any, session_id: str, game_id: str, now: float) -> Any:
    row = connection.execute("SELECT * FROM games WHERE id = ? AND session_id = ?", (game_id, session_id)).fetchone()
    if row is None:
        raise GameError("GAME_NOT_FOUND", "游戏不存在", 404)
    return _expire_if_needed(connection, row, now)


def _require_revision(row: Any, revision: int) -> None:
    if row["revision"] != revision:
        raise GameError("REVISION_CONFLICT", "游戏状态已更新，请刷新")


def _require_playing(row: Any) -> None:
    if row["status"] != "playing":
        raise GameError("GAME_FINISHED", "本局游戏已结束")


def _check_position(board: list[list[int]], row: int, col: int) -> None:
    if row >= len(board) or col >= len(board[row]):
        raise GameError("INVALID_INPUT", "坐标超出棋盘范围", 400)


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

    now = time.time()
    with transaction() as connection:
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
    now = time.time()
    with transaction() as connection:
        row = connection.execute(
            "SELECT * FROM games WHERE session_id = ? AND status = 'playing' ORDER BY started_at DESC LIMIT 1",
            (session_id,),
        ).fetchone()
        if row is None:
            return None
        row = _expire_if_needed(connection, row, now)
        return _state(row, now) if row["status"] == "playing" else None


def get_game(session_id: str, game_id: str) -> dict[str, Any]:
    now = time.time()
    with transaction() as connection:
        row = _get_owned_game(connection, session_id, game_id, now)
        return _state(row, now)


def match(session_id: str, nickname: str, game_id: str, p1: dict[str, int], p2: dict[str, int], revision: int) -> dict[str, Any]:
    now = time.time()
    expired = False
    with transaction() as connection:
        row = _get_owned_game(connection, session_id, game_id, now)
        if row["status"] != "playing":
            expired = True
        else:
            _require_revision(row, revision)
            board = _decode_board(row["board_json"])
            _check_position(board, p1["row"], p1["col"])
            _check_position(board, p2["row"], p2["col"])
            first = (p1["row"], p1["col"])
            second = (p2["row"], p2["col"])
            path = None
            if first != second and board[first[0]][first[1]] != 0 and board[first[0]][first[1]] == board[second[0]][second[1]]:
                path = _engine_call("find_path", board, first, second)

            if path is None:
                return {"matched": False, "path": None, "reshuffled": False, "state": _state(row, now)}

            new_board = _engine_call("remove_pair", board, first, second)
            score = _engine_call("calculate_score", row["score"])
            status = "won" if _engine_call("is_cleared", new_board) else "playing"
            reshuffled = False
            if status == "playing" and not _engine_call("has_available_move", new_board):
                new_board = _engine_call("shuffle_board", new_board)
                reshuffled = True

            next_revision = row["revision"] + 1
            connection.execute(
                "UPDATE games SET board_json = ?, score = ?, status = ?, revision = ? WHERE id = ?",
                (json.dumps(new_board, separators=(",", ":")), score, status, next_revision, game_id),
            )
            updated = connection.execute("SELECT * FROM games WHERE id = ?", (game_id,)).fetchone()
            if status == "won":
                _save_score(connection, updated, nickname, now)
            return {
                "matched": True,
                "path": [{"row": point[0], "col": point[1]} for point in path],
                "reshuffled": reshuffled,
                "state": _state(updated, now),
            }
    if expired:
        raise GameError("GAME_FINISHED", "本局游戏已结束")
    raise GameError("INTERNAL_ERROR", "游戏操作失败", 500)


def hint(session_id: str, game_id: str, revision: int) -> dict[str, Any]:
    now = time.time()
    expired = False
    with transaction() as connection:
        row = _get_owned_game(connection, session_id, game_id, now)
        if row["status"] != "playing":
            expired = True
        else:
            _require_revision(row, revision)
            if row["hints_left"] <= 0:
                raise GameError("NO_HINTS", "提示次数已用完")
            pair = _engine_call("get_hint", _decode_board(row["board_json"]))
            if pair is None:
                raise GameError("SHUFFLE_FAILED", "当前棋盘没有可用匹配")
            connection.execute(
                "UPDATE games SET hints_left = hints_left - 1, revision = revision + 1 WHERE id = ?",
                (game_id,),
            )
            updated = connection.execute("SELECT * FROM games WHERE id = ?", (game_id,)).fetchone()
            return {
                "pair": [
                    {"row": pair[0][0], "col": pair[0][1]},
                    {"row": pair[1][0], "col": pair[1][1]},
                ],
                "state": _state(updated, now),
            }
    if expired:
        raise GameError("GAME_FINISHED", "本局游戏已结束")
    raise GameError("INTERNAL_ERROR", "游戏操作失败", 500)


def shuffle(session_id: str, game_id: str, revision: int) -> dict[str, Any]:
    now = time.time()
    expired = False
    with transaction() as connection:
        row = _get_owned_game(connection, session_id, game_id, now)
        if row["status"] != "playing":
            expired = True
        else:
            _require_revision(row, revision)
            if row["shuffles_left"] <= 0:
                raise GameError("NO_SHUFFLES", "重排次数已用完")
            board = _engine_call("shuffle_board", _decode_board(row["board_json"]))
            connection.execute(
                "UPDATE games SET board_json = ?, shuffles_left = shuffles_left - 1, revision = revision + 1 WHERE id = ?",
                (json.dumps(board, separators=(",", ":")), game_id),
            )
            updated = connection.execute("SELECT * FROM games WHERE id = ?", (game_id,)).fetchone()
            return {"state": _state(updated, now)}
    if expired:
        raise GameError("GAME_FINISHED", "本局游戏已结束")
    raise GameError("INTERNAL_ERROR", "游戏操作失败", 500)


def abandon(session_id: str, game_id: str, revision: int) -> dict[str, Any]:
    now = time.time()
    expired = False
    with transaction() as connection:
        row = _get_owned_game(connection, session_id, game_id, now)
        if row["status"] != "playing":
            expired = True
        else:
            _require_revision(row, revision)
            connection.execute(
                "UPDATE games SET status = 'lost', revision = revision + 1 WHERE id = ?",
                (game_id,),
            )
            updated = connection.execute("SELECT * FROM games WHERE id = ?", (game_id,)).fetchone()
            return {"state": _state(updated, now)}
    if expired:
        raise GameError("GAME_FINISHED", "本局游戏已结束")
    raise GameError("INTERNAL_ERROR", "游戏操作失败", 500)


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
