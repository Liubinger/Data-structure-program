"""API, session isolation, state revision, and persistence tests."""

import json
import shutil
import socket
import subprocess
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from backend import engine
from backend import game_service
from backend.database import connect
from backend.main import app


def _generate_board(rows, cols, _tile_types):
    # Test double only: paired rows let the HTTP checks exercise all tile IDs.
    return [[((row * cols + col) // 2) % _tile_types + 1 for col in range(cols)] for row in range(rows)]


def _find_path(board, p1, p2):
    if p1 != p2 and board[p1[0]][p1[1]] != 0 and board[p1[0]][p1[1]] == board[p2[0]][p2[1]]:
        return [p1, p2]
    return None


def _remove_pair(board, p1, p2):
    result = [row[:] for row in board]
    result[p1[0]][p1[1]] = 0
    result[p2[0]][p2[1]] = 0
    return result


def _get_hint(board):
    for row in range(len(board)):
        for col in range(len(board[row])):
            for next_row in range(row, len(board)):
                for next_col in range(len(board[next_row])):
                    if _find_path(board, (row, col), (next_row, next_col)):
                        return (row, col), (next_row, next_col)
    return None


def _has_available_move(board):
    return _get_hint(board) is not None


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("LINKUP_DATABASE_PATH", str(tmp_path / "api-test.sqlite3"))
    monkeypatch.setattr(engine, "generate_board", _generate_board, raising=False)
    monkeypatch.setattr(engine, "find_path", _find_path, raising=False)
    monkeypatch.setattr(engine, "remove_pair", _remove_pair, raising=False)
    monkeypatch.setattr(engine, "get_hint", _get_hint, raising=False)
    monkeypatch.setattr(engine, "has_available_move", _has_available_move, raising=False)
    monkeypatch.setattr(engine, "shuffle_board", lambda board: [row[:] for row in board], raising=False)
    monkeypatch.setattr(engine, "calculate_score", lambda score: score + 100, raising=False)
    monkeypatch.setattr(engine, "is_cleared", lambda board: not any(value for row in board for value in row), raising=False)
    with TestClient(app) as test_client:
        yield test_client


def _login(client, nickname="Player"):
    response = client.post("/api/login", json={"nickname": nickname})
    assert response.status_code == 200
    return response.json()


def _auth(token):
    return {"Authorization": f"Bearer {token}"}


def _new_game(client, token):
    response = client.post("/api/games", headers=_auth(token), json={"difficulty": "easy"})
    assert response.status_code == 201
    return response.json()["state"]


def test_login_validation_and_session_revocation(client):
    assert client.post("/api/login", json={"nickname": "   "}).status_code == 400
    assert client.post("/api/login", json={"nickname": "bad\nname"}).status_code == 400

    signed_in = _login(client, "  小牛  ")
    assert signed_in["nickname"] == "小牛"
    assert client.get("/api/games/active", headers=_auth(signed_in["token"])).json() == {"state": None}
    assert client.post("/api/logout", headers=_auth(signed_in["token"])).json() == {"success": True}
    unauthorized = client.get("/api/games/active", headers=_auth(signed_in["token"]))
    assert unauthorized.status_code == 401
    assert unauthorized.json()["error"]["code"] == "UNAUTHORIZED"


def test_game_creation_match_revision_and_owner_isolation(client):
    first = _login(client, "First")
    second = _login(client, "Second")
    state = _new_game(client, first["token"])
    assert len(state["board"]) == 6
    assert state["hints_left"] == 3
    assert state["shuffles_left"] == 2

    conflict = client.post(
        f"/api/games/{state['game_id']}/match",
        headers=_auth(first["token"]),
        json={"p1": {"row": 0, "col": 0}, "p2": {"row": 0, "col": 1}, "revision": 5},
    )
    assert conflict.status_code == 409
    assert conflict.json()["error"]["code"] == "REVISION_CONFLICT"

    out_of_bounds = client.post(
        f"/api/games/{state['game_id']}/match",
        headers=_auth(first["token"]),
        json={"p1": {"row": 99, "col": 0}, "p2": {"row": 0, "col": 1}, "revision": 0},
    )
    assert out_of_bounds.status_code == 400
    assert out_of_bounds.json()["error"]["code"] == "INVALID_INPUT"

    unmatched = client.post(
        f"/api/games/{state['game_id']}/match",
        headers=_auth(first["token"]),
        json={"p1": {"row": 0, "col": 0}, "p2": {"row": 0, "col": 0}, "revision": 0},
    )
    assert unmatched.status_code == 200
    assert unmatched.json()["matched"] is False
    assert unmatched.json()["state"]["revision"] == 0

    matched = client.post(
        f"/api/games/{state['game_id']}/match",
        headers=_auth(first["token"]),
        json={"p1": {"row": 0, "col": 0}, "p2": {"row": 0, "col": 1}, "revision": 0},
    ).json()
    assert matched["matched"] is True
    assert matched["path"] == [{"row": 0, "col": 0}, {"row": 0, "col": 1}]
    assert matched["state"]["score"] == 100
    assert matched["state"]["revision"] == 1

    hidden = client.get(f"/api/games/{state['game_id']}", headers=_auth(second["token"]))
    assert hidden.status_code == 404
    assert hidden.json()["error"]["code"] == "GAME_NOT_FOUND"


def test_hint_shuffle_and_active_game_constraint(client):
    signed_in = _login(client)
    state = _new_game(client, signed_in["token"])
    headers = _auth(signed_in["token"])

    active = client.get("/api/games/active", headers=headers).json()["state"]
    assert active["game_id"] == state["game_id"]
    exists = client.post("/api/games", headers=headers, json={"difficulty": "normal"})
    assert exists.status_code == 409
    assert exists.json()["error"]["code"] == "ACTIVE_GAME_EXISTS"

    hint = client.post(f"/api/games/{state['game_id']}/hint", headers=headers, json={"revision": 0})
    assert hint.status_code == 200
    assert hint.json()["state"]["hints_left"] == 2
    assert hint.json()["state"]["revision"] == 1

    shuffled = client.post(f"/api/games/{state['game_id']}/shuffle", headers=headers, json={"revision": 1})
    assert shuffled.status_code == 200
    assert shuffled.json()["state"]["shuffles_left"] == 1
    assert shuffled.json()["state"]["revision"] == 2


def test_failed_automatic_shuffle_rolls_back_match(client, monkeypatch):
    signed_in = _login(client)
    state = _new_game(client, signed_in["token"])
    monkeypatch.setattr(engine, "has_available_move", lambda _board: False)

    def fail_shuffle(_board):
        raise ValueError("no arrangement")

    monkeypatch.setattr(engine, "shuffle_board", fail_shuffle)
    response = client.post(
        f"/api/games/{state['game_id']}/match",
        headers=_auth(signed_in["token"]),
        json={"p1": {"row": 0, "col": 0}, "p2": {"row": 0, "col": 1}, "revision": 0},
    )
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "SHUFFLE_FAILED"
    latest = client.get(f"/api/games/{state['game_id']}", headers=_auth(signed_in["token"])).json()["state"]
    assert latest["score"] == 0
    assert latest["revision"] == 0
    assert latest["board"] == state["board"]


def test_timeout_abandon_and_only_wins_are_ranked(client):
    signed_in = _login(client, "Winner")
    headers = _auth(signed_in["token"])
    state = _new_game(client, signed_in["token"])

    with connect() as connection:
        board = [[0] * 6 for _ in range(6)]
        board[0][:2] = [1, 1]
        connection.execute("UPDATE games SET board_json = ? WHERE id = ?", (json.dumps(board), state["game_id"]))
    completed = client.post(
        f"/api/games/{state['game_id']}/match",
        headers=headers,
        json={"p1": {"row": 0, "col": 0}, "p2": {"row": 0, "col": 1}, "revision": 0},
    )
    assert completed.status_code == 200
    assert completed.json()["state"]["status"] == "won"
    ranking = client.get("/api/ranking?difficulty=easy").json()
    assert ranking["items"] == [{"rank": 1, "nickname": "Winner", "score": 100, "elapsed_seconds": ranking["items"][0]["elapsed_seconds"]}]

    abandoned = _new_game(client, signed_in["token"])
    result = client.post(f"/api/games/{abandoned['game_id']}/abandon", headers=headers, json={"revision": 0})
    assert result.status_code == 200
    assert result.json()["state"]["status"] == "lost"
    assert len(client.get("/api/ranking?difficulty=easy").json()["items"]) == 1

    expired = _new_game(client, signed_in["token"])
    with connect() as connection:
        connection.execute("UPDATE games SET deadline_at = 0 WHERE id = ?", (expired["game_id"],))
    state_after_timeout = client.get(f"/api/games/{expired['game_id']}", headers=headers).json()["state"]
    assert state_after_timeout["status"] == "lost"
    assert state_after_timeout["revision"] == 1


def test_invalid_json_and_ranking_difficulty_use_error_contract(client):
    signed_in = _login(client)
    bad_body = client.post("/api/games", headers=_auth(signed_in["token"]), json={"difficulty": "hard"})
    assert bad_body.status_code == 400
    assert bad_body.json()["error"]["code"] == "INVALID_INPUT"

    bad_ranking = client.get("/api/ranking?difficulty=hard")
    assert bad_ranking.status_code == 400
    assert bad_ranking.json()["error"]["code"] == "INVALID_INPUT"


@pytest.mark.parametrize("difficulty,size", [("easy", 6), ("normal", 8)])
def test_frontend_snapshots_and_terminal_resume(client, difficulty, size):
    user = _login(client)
    headers = _auth(user["token"])
    created = client.post("/api/games", headers=headers, json={"difficulty": difficulty})
    assert created.status_code == 201
    assert created.headers["cache-control"] == "no-store"
    state = created.json()["state"]
    assert len(state["board"]) == size and all(len(row) == size for row in state["board"])
    assert set(state) == {"game_id", "difficulty", "board", "score", "remaining_seconds", "status", "hints_left", "shuffles_left", "revision"}
    path = f"/api/games/{state['game_id']}"
    ended = client.post(path + "/abandon", headers=headers, json={"revision": 0}).json()["state"]
    assert ended["status"] == "lost" and ended["revision"] == 1
    assert client.get("/api/games/active", headers=headers).json() == {"state": None}
    assert client.get(path, headers=headers).json() == {"state": ended}
    assert client.post(path + "/hint", headers=headers, json={"revision": 1}).json()["error"]["code"] == "GAME_FINISHED"


@pytest.mark.parametrize("action,engine_function", [("match", "remove_pair"), ("hint", "get_hint"), ("shuffle", "shuffle_board")])
def test_deadline_crossed_during_engine_work_discards_operation(client, monkeypatch, action, engine_function):
    user = _login(client)
    state = _new_game(client, user["token"])
    clock = [time.time()]
    monkeypatch.setattr(game_service, "time", SimpleNamespace(time=lambda: clock[0]))
    original = getattr(engine, engine_function)

    def slow_engine(*args):
        result = original(*args)
        clock[0] += 181
        return result

    monkeypatch.setattr(engine, engine_function, slow_engine)
    body = {"revision": 0}
    if action == "match":
        body.update(p1={"row": 0, "col": 0}, p2={"row": 0, "col": 1})
    path = f"/api/games/{state['game_id']}"
    response = client.post(path + "/" + action, headers=_auth(user["token"]), json=body)
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "GAME_FINISHED"
    after = client.get(path, headers=_auth(user["token"])).json()["state"]
    assert after == {**state, "remaining_seconds": 0, "status": "lost", "revision": 1}
    assert client.get(path, headers=_auth(user["token"])).json()["state"] == after
    assert client.get("/api/ranking?difficulty=easy").json()["items"] == []


def test_deadline_uses_time_after_transaction_lock(client, monkeypatch):
    user = _login(client)
    state = _new_game(client, user["token"])
    clock = [time.time()]
    original = game_service.transaction
    monkeypatch.setattr(game_service, "time", SimpleNamespace(time=lambda: clock[0]))

    @contextmanager
    def delayed_transaction():
        with original() as connection:
            clock[0] += 181
            yield connection

    monkeypatch.setattr(game_service, "transaction", delayed_transaction)
    response = client.post(f"/api/games/{state['game_id']}/hint", headers=_auth(user["token"]), json={"revision": 0})
    assert response.status_code == 409
    with connect() as connection:
        row = connection.execute("SELECT status, hints_left, revision FROM games WHERE id = ?", (state["game_id"],)).fetchone()
        assert tuple(row) == ("lost", 3, 1)


@pytest.mark.parametrize("expired", [False, True])
def test_session_rechecked_after_initial_authentication(client, monkeypatch, expired):
    user = _login(client)
    original = game_service.create_game

    def invalidate_before_transaction(session_id, difficulty):
        with connect() as connection:
            column = "expires_at" if expired else "revoked_at"
            connection.execute(f"UPDATE player_sessions SET {column} = 0 WHERE id = ?", (session_id,))
        return original(session_id, difficulty)

    monkeypatch.setattr(game_service, "create_game", invalidate_before_transaction)
    response = client.post("/api/games", headers=_auth(user["token"]), json={"difficulty": "easy"})
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "UNAUTHORIZED"
    with connect() as connection:
        assert connection.execute("SELECT COUNT(*) FROM games").fetchone()[0] == 0


def test_same_revision_concurrent_match_scores_once(client):
    user = _login(client)
    state = _new_game(client, user["token"])
    barrier = threading.Barrier(2)

    def submit():
        barrier.wait(timeout=5)
        return client.post(f"/api/games/{state['game_id']}/match", headers=_auth(user["token"]),
                           json={"revision": 0, "p1": {"row": 0, "col": 0}, "p2": {"row": 0, "col": 1}})

    with ThreadPoolExecutor(max_workers=2) as pool:
        responses = list(pool.map(lambda _: submit(), range(2)))
    assert sorted(r.status_code for r in responses) == [200, 409]
    rejected = next(r for r in responses if r.status_code == 409)
    assert rejected.json()["error"]["code"] == "REVISION_CONFLICT"
    after = client.get(f"/api/games/{state['game_id']}", headers=_auth(user["token"])).json()["state"]
    assert after["score"] == 100 and after["revision"] == 1


@pytest.mark.parametrize("action,limit,code", [("hint", 3, "NO_HINTS"), ("shuffle", 2, "NO_SHUFFLES")])
def test_prop_limits_and_stale_requests_do_not_consume(client, action, limit, code):
    user = _login(client)
    state = _new_game(client, user["token"])
    path = f"/api/games/{state['game_id']}"
    for revision in range(limit):
        response = client.post(path + "/" + action, headers=_auth(user["token"]), json={"revision": revision})
        assert response.status_code == 200
    response = client.post(path + "/" + action, headers=_auth(user["token"]), json={"revision": limit})
    assert response.status_code == 409 and response.json()["error"]["code"] == code
    assert client.get(path, headers=_auth(user["token"])).json()["state"]["revision"] == limit


@pytest.mark.parametrize("body", [{"difficulty": "hard"}, {"difficulty": "easy", "mode": "story"},
                                      {"difficulty": "easy", "score": 9999}])
def test_mock_extensions_and_client_scores_are_not_accepted(client, body):
    response = client.post("/api/games", headers=_auth(_login(client)["token"]), json=body)
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "INVALID_INPUT"


def test_invalid_engine_snapshot_rolls_back_create(client, monkeypatch):
    monkeypatch.setattr(engine, "generate_board", lambda *_: [[1, 1]])
    user = _login(client)
    with TestClient(app, raise_server_exceptions=False) as errors:
        response = errors.post("/api/games", headers=_auth(user["token"]), json={"difficulty": "easy"})
    assert response.status_code == 500
    assert response.json()["error"]["code"] == "INTERNAL_ERROR"
    assert client.get("/api/games/active", headers=_auth(user["token"])).json() == {"state": None}


def test_invalid_shuffle_output_rolls_back(client, monkeypatch):
    user = _login(client)
    state = _new_game(client, user["token"])
    monkeypatch.setattr(engine, "shuffle_board", lambda board: [[0] * 6 for _ in board])
    path = f"/api/games/{state['game_id']}"
    response = client.post(path + "/shuffle", headers=_auth(user["token"]), json={"revision": 0})
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "SHUFFLE_FAILED"
    after = client.get(path, headers=_auth(user["token"])).json()["state"]
    assert after["board"] == state["board"] and after["revision"] == 0 and after["shuffles_left"] == 2


def test_wins_are_atomic_idempotent_and_keep_only_session_best(client, monkeypatch):
    user = _login(client, "same-name")
    headers = _auth(user["token"])
    clock = [time.time()]
    monkeypatch.setattr(game_service, "time", SimpleNamespace(time=lambda: clock[0]))

    def win(elapsed):
        state = _new_game(client, user["token"])
        board = [[0] * 6 for _ in range(6)]
        board[0][:2] = [1, 1]
        with connect() as connection:
            connection.execute("UPDATE games SET board_json = ? WHERE id = ?", (json.dumps(board), state["game_id"]))
        clock[0] += elapsed
        path = f"/api/games/{state['game_id']}"
        body = {"revision": 0, "p1": {"row": 0, "col": 0}, "p2": {"row": 0, "col": 1}}
        response = client.post(path + "/match", headers=headers, json=body)
        assert response.status_code == 200
        final = response.json()["state"]
        assert final["status"] == "won" and final["score"] == 100 and final["revision"] == 1
        # Model a lost response: resend the old request, then recover the terminal ID.
        assert client.post(path + "/match", headers=headers, json=body).status_code == 409
        assert client.get("/api/games/active", headers=headers).json() == {"state": None}
        assert client.get(path, headers=headers).json()["state"] == final
        with connect() as connection:
            return dict(connection.execute("SELECT * FROM scores").fetchone())

    first = win(40)
    assert first["elapsed_seconds"] == 40
    assert win(50) == first
    better = win(20)
    assert better["elapsed_seconds"] == 20 and better["id"] == first["id"]
    assert win(20) == better  # Equal records keep the earlier achievement.
    assert client.get("/api/ranking?difficulty=easy").json()["items"] == [
        {"rank": 1, "nickname": "same-name", "score": 100, "elapsed_seconds": 20}
    ]


def test_ranking_orders_all_ties_limits_50_and_isolates_difficulty(client):
    users = [_login(client, "same-name") for _ in range(53)]
    with connect() as connection:
        sessions = connection.execute("SELECT id FROM player_sessions ORDER BY rowid").fetchall()
        for index, session in enumerate(sessions):
            score = 200 if index == 52 else 100
            elapsed = 5 if index == 51 else 10
            achieved = 1 if index == 50 else 2
            connection.execute(
                "INSERT INTO scores (session_id,nickname,difficulty,score,elapsed_seconds,achieved_at) VALUES (?,?,?,?,?,?)",
                (session["id"], f"entry-{index}", "easy", score, elapsed, achieved),
            )
        connection.execute(
            "INSERT INTO scores (session_id,nickname,difficulty,score,elapsed_seconds,achieved_at) VALUES (?,?,?,?,?,?)",
            (sessions[0]["id"], "normal-only", "normal", 9999, 0, 0),
        )
    result = client.get("/api/ranking?difficulty=easy").json()
    expected_indices = [52, 51, 50] + list(range(47))
    assert len(result["items"]) == 50
    assert [item["nickname"] for item in result["items"]] == [f"entry-{i}" for i in expected_indices]
    assert [item["rank"] for item in result["items"]] == list(range(1, 51))
    assert client.get("/api/ranking?difficulty=normal").json()["items"][0]["nickname"] == "normal-only"
    assert users[0]["token"] != users[1]["token"]


def test_missing_engine_returns_clear_error_without_creating_game(client, monkeypatch):
    monkeypatch.delattr(engine, "generate_board")
    user = _login(client)
    response = client.post("/api/games", headers=_auth(user["token"]), json={"difficulty": "easy"})
    assert response.status_code == 500
    assert response.json() == {"error": {"code": "INTERNAL_ERROR", "message": "游戏引擎尚未就绪"}}
    assert client.get("/api/games/active", headers=_auth(user["token"])).json() == {"state": None}


def test_both_frontend_entries_and_assets_are_served(client):
    for path in ("/", "/story.html", "/api.js", "/http-contract.js", "/basic.css"):
        assert client.get(path).status_code == 200
    assert client.get("/api/ranking?difficulty=easy").headers["content-type"].startswith("application/json")


def test_real_http_with_frontend_check_script_and_stub_engine(client):
    """Run A's unchanged checker against FastAPI/SQLite with explicit engine doubles."""
    import uvicorn

    node = shutil.which("node")
    if node is None:
        pytest.skip("Node.js is required for the frontend HTTP contract checker")
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        listener.listen(128)
        port = listener.getsockname()[1]
        server = uvicorn.Server(uvicorn.Config(app, log_level="critical", lifespan="off"))
        thread = threading.Thread(target=server.run, kwargs={"sockets": [listener]}, daemon=True)
        thread.start()
        try:
            deadline = time.monotonic() + 5
            while not server.started and thread.is_alive() and time.monotonic() < deadline:
                time.sleep(0.01)
            assert server.started, "Test HTTP server did not start"
            result = subprocess.run(
                [node, "frontend/check-api.mjs", f"http://127.0.0.1:{port}"],
                cwd=Path(__file__).resolve().parents[1], capture_output=True, timeout=30,
            )
            assert result.returncode == 0, result.stdout.decode("utf-8") + result.stderr.decode("utf-8")
            assert "PASS" in result.stdout.decode("utf-8")
        finally:
            server.should_exit = True
            thread.join(timeout=5)
            assert not thread.is_alive(), "Test HTTP server did not stop"
