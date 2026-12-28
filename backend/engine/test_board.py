from engine.board import (
    create_board, has_any_match, remove_pair,
    is_cleared, shuffle_board, DIFFICULTY,
)
from engine.pathfinder import EMPTY


def test_board_has_outer_empty_border():
    board = create_board("easy", seed=42)
    assert all(v == EMPTY for v in board[0])
    assert all(v == EMPTY for v in board[-1])
    assert all(row[0] == EMPTY and row[-1] == EMPTY for row in board)


def test_board_is_initially_solvable():
    for diff in DIFFICULTY:
        board = create_board(diff, seed=123)
        assert has_any_match(board), f"{diff} 难度开局无解"


def test_remove_pair():
    board = create_board("easy", seed=1)
    rows, cols = len(board), len(board[0])
    found = None
    for r in range(1, rows - 1):
        for c in range(1, cols - 1):
            if board[r][c] != EMPTY:
                found = (r, c)
                break
        if found:
            break
    assert found is not None
    # 找另一个相同值
    val = board[found[0]][found[1]]
    other = None
    for r in range(1, rows - 1):
        for c in range(1, cols - 1):
            if (r, c) != found and board[r][c] == val:
                other = (r, c)
                break
        if other:
            break
    assert other is not None
    remove_pair(board, found, other)
    assert board[found[0]][found[1]] == EMPTY
    assert board[other[0]][other[1]] == EMPTY


def test_shuffle_preserves_solvability():
    board = create_board("easy", seed=7)
    ok = shuffle_board(board, seed=99)
    assert ok is True
    assert has_any_match(board)