from engine.game import EngineGame
from engine.pathfinder import EMPTY


def test_initial_state():
    game = EngineGame("easy", seed=42)
    assert game.score == 0
    assert game.remaining_pairs > 0
    assert not game.is_win()
    assert not game.is_deadlock()


def test_hint_returns_pair():
    game = EngineGame("easy", seed=42)
    hint = game.use_hint()
    assert hint is not None
    a, b = hint
    assert game.board[a[0]][a[1]] == game.board[b[0]][b[1]]
    assert game.board[a[0]][a[1]] != EMPTY


def test_successful_link_increases_score():
    game = EngineGame("easy", seed=42)
    hint = game.use_hint()
    assert hint is not None
    a, b = hint
    ok, path, reason = game.try_link(a, b)
    assert ok is True
    assert path is not None
    assert game.score > 0
    assert game.board[a[0]][a[1]] == EMPTY
    assert game.board[b[0]][b[1]] == EMPTY


def test_link_different_tiles_fails():
    game = EngineGame("easy", seed=42)
    # 找两个不同值的格子
    rows, cols = len(game.board), len(game.board[0])
    first = None
    second = None
    for r in range(1, rows - 1):
        for c in range(1, cols - 1):
            if game.board[r][c] != EMPTY:
                if first is None:
                    first = (r, c)
                elif game.board[r][c] != game.board[first[0]][first[1]]:
                    second = (r, c)
                    break
        if second:
            break
    assert first and second
    ok, _, reason = game.try_link(first, second)
    assert ok is False
    assert "图案不同" in reason


def test_shuffle_resets_combo():
    game = EngineGame("easy", seed=42)
    hint = game.use_hint()
    a, b = hint
    game.try_link(a, b)
    assert game.combo == 1
    game.use_shuffle()
    assert game.combo == 0