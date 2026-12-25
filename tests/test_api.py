"""API, session isolation, state revision, and persistence tests."""

import json

import pytest
from fastapi.testclient import TestClient

from backend import engine
from backend.database import connect
from backend.main import app


def _generate_board(rows, cols, _tile_types):
    return [[1 for _ in range(cols)] for _ in range(rows)]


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
        connection.execute("UPDATE games SET board_json = ? WHERE id = ?", (json.dumps([[1, 1]]), state["game_id"]))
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
