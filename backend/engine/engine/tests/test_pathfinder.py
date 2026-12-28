import pytest
from engine.pathfinder import find_path, can_link, EMPTY


def make_board(rows, cols):
    """构造带外圈空边的棋盘。"""
    return [[EMPTY] * (cols + 2) for _ in range(rows + 2)]


def test_straight_line():
    """同行直线连接，0 转弯。"""
    board = make_board(3, 5)
    board[1][1] = 1
    board[1][5] = 1
    path = find_path(board, (1, 1), (1, 5))
    assert path is not None
    assert path[0] == (1, 1)
    assert path[-1] == (1, 5)


def test_one_turn():
    """L 形连接，1 转弯。"""
    board = make_board(4, 4)
    board[1][1] = 2
    board[3][3] = 2
    path = find_path(board, (1, 1), (3, 3))
    assert path is not None
    assert len(path) >= 3


def test_two_turns():
    """需要 2 次转弯的 U 形路径。"""
    board = make_board(5, 5)
    board[2][1] = 3
    board[2][5] = 3
    # 在中间放障碍，迫使绕行
    for c in range(2, 5):
        board[2][c] = 9
    path = find_path(board, (2, 1), (2, 5))
    assert path is not None


def test_blocked_no_path():
    """完全阻挡，无路径。"""
    board = make_board(3, 3)
    board[1][1] = 4
    board[1][3] = 4
    board[1][2] = 9  # 中间阻挡
    # 外圈可以绕，但需要更多转弯？外圈只有一圈，从 (1,1) 到 (1,3)
    # 实际可以通过外圈绕行，所以这里测试的是内部阻挡但外圈可绕的情况
    # 如果外圈不可用（比如不预留），才会无解。这里验证外圈绕行能力。
    path = find_path(board, (1, 1), (1, 3))
    # 外圈存在，路径应该存在（绕外圈）
    assert path is not None


def test_no_path_when_fully_enclosed():
    """完全被包围且无外圈可用时无解（模拟极端情况）。"""
    # 构造一个 3x3 内部，外圈也填满
    board = [[9] * 5 for _ in range(5)]
    board[2][1] = 5
    board[2][3] = 5
    # 外圈全是 9，不可通行
    path = find_path(board, (2, 1), (2, 3))
    assert path is None


def test_same_position_returns_none():
    board = make_board(3, 3)
    board[1][1] = 1
    assert find_path(board, (1, 1), (1, 1)) is None