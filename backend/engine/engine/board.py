"""棋盘生成、可解性保障与重排。"""

import random
from typing import List, Tuple, Optional

from .pathfinder import find_path, EMPTY

# 难度配置：棋盘尺寸（不含外圈）、图案种类数
DIFFICULTY = {
    "easy":   (6, 8, 6),    # rows, cols, pattern_kinds
    "normal": (8, 10, 8),
    "hard":   (10, 12, 10),
}


def create_board(difficulty: str = "normal", seed: Optional[int] = None) -> List[List[int]]:
    """
    生成带外圈空边的可解棋盘。
    返回 (rows+2) x (cols+2) 的二维列表，外圈全为 EMPTY。
    """
    if difficulty not in DIFFICULTY:
        raise ValueError(f"未知难度: {difficulty}")

    rows, cols, kinds = DIFFICULTY[difficulty]
    rng = random.Random(seed)

    total = rows * cols
    if total % 2 != 0:
        raise ValueError("棋盘格子数必须为偶数")

    # 生成成对图案
    pairs = total // 2
    tiles = []
    for i in range(pairs):
        tile_id = (i % kinds) + 1
        tiles.extend([tile_id, tile_id])
    rng.shuffle(tiles)

    # 填充内部棋盘
    inner = [[tiles[r * cols + c] for c in range(cols)] for r in range(rows)]

    # 加外圈空边
    board = [[EMPTY] * (cols + 2)]
    for row in inner:
        board.append([EMPTY] + row + [EMPTY])
    board.append([EMPTY] * (cols + 2))

    # 可解性保障：最多尝试 10 次重排
    for _ in range(10):
        if has_any_match(board):
            return board
        _shuffle_inner(board, rng)

    # 兜底：强制放一对相邻可消
    _force_adjacent_pair(board)
    return board


def _shuffle_inner(board: List[List[int]], rng: random.Random) -> None:
    """只打乱内部非空格子。"""
    rows, cols = len(board), len(board[0])
    positions = []
    values = []
    for r in range(1, rows - 1):
        for c in range(1, cols - 1):
            if board[r][c] != EMPTY:
                positions.append((r, c))
                values.append(board[r][c])
    rng.shuffle(values)
    for (r, c), v in zip(positions, values):
        board[r][c] = v


def _force_adjacent_pair(board: List[List[int]]) -> None:
    """强制在左上角放一对相邻相同图案，保证开局有解。"""
    if len(board) < 4 or len(board[0]) < 4:
        return
    # 找一个已有图案的值
    val = None
    for r in range(1, len(board) - 1):
        for c in range(1, len(board[0]) - 1):
            if board[r][c] != EMPTY:
                val = board[r][c]
                break
        if val is not None:
            break
    if val is None:
        return
    board[1][1] = val
    board[1][2] = val


def has_any_match(board: List[List[int]]) -> bool:
    """检测棋盘上是否存在至少一对可连接的相同图案。"""
    rows, cols = len(board), len(board[0])
    # 按图案值分组
    groups = {}
    for r in range(rows):
        for c in range(cols):
            v = board[r][c]
            if v != EMPTY:
                groups.setdefault(v, []).append((r, c))

    for positions in groups.values():
        n = len(positions)
        for i in range(n):
            for j in range(i + 1, n):
                if find_path(board, positions[i], positions[j]) is not None:
                    return True
    return False


def find_all_matches(board: List[List[int]]) -> List[Tuple[Tuple[int, int], Tuple[int, int]]]:
    """返回所有可消除的配对（用于提示或死局检测）。"""
    rows, cols = len(board), len(board[0])
    groups = {}
    for r in range(rows):
        for c in range(cols):
            v = board[r][c]
            if v != EMPTY:
                groups.setdefault(v, []).append((r, c))

    matches = []
    for positions in groups.values():
        n = len(positions)
        for i in range(n):
            for j in range(i + 1, n):
                if find_path(board, positions[i], positions[j]) is not None:
                    matches.append((positions[i], positions[j]))
    return matches


def remove_pair(board: List[List[int]], a: Tuple[int, int], b: Tuple[int, int]) -> None:
    """消除一对格子（原地修改）。"""
    board[a[0]][a[1]] = EMPTY
    board[b[0]][b[1]] = EMPTY


def shuffle_board(board: List[List[int]], seed: Optional[int] = None) -> bool:
    """
    重排棋盘。返回 True 表示重排后存在可消除对。
    保留外圈空边不变。
    """
    rng = random.Random(seed)
    for _ in range(10):
        _shuffle_inner(board, rng)
        if has_any_match(board):
            return True
    _force_adjacent_pair(board)
    return has_any_match(board)


def is_cleared(board: List[List[int]]) -> bool:
    """棋盘是否已清空（忽略外圈）。"""
    rows, cols = len(board), len(board[0])
    for r in range(1, rows - 1):
        for c in range(1, cols - 1):
            if board[r][c] != EMPTY:
                return False
    return True