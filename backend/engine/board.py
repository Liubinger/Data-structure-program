from __future__ import annotations

import random
from collections import Counter

EMPTY = 0


def generate_board(rows: int, cols: int, tile_types: int, rng: random.Random | None = None) -> list[list[int]]:
    """生成 rows×cols、不含边框的棋盘；图案成对出现且保证至少有一步可消。"""
    rng = rng or random.Random()
    if rows * cols % 2 != 0:
        raise ValueError("棋盘格子数必须为偶数")
    if tile_types <= 0:
        raise ValueError("tile_types 必须为正")

    total = rows * cols
    pairs = total // 2
    for _attempt in range(50):
        values = [1 + (i % tile_types) for i in range(pairs)]
        values = values + values          # 成对，保证每种图案总数为偶
        rng.shuffle(values)
        board = [values[r * cols:(r + 1) * cols] for r in range(rows)]
        if has_available_move(board):
            return board
    # 极端情况兜底：再尝试一次带修复的重排
    return shuffle_board(board, rng)


def remove_pair(board: list[list[int]], p1: tuple[int, int], p2: tuple[int, int]) -> list[list[int]]:
    """返回新棋盘，p1/p2 置空。"""
    new = [row[:] for row in board]
    new[p1[0]][p1[1]] = EMPTY
    new[p2[0]][p2[1]] = EMPTY
    return new


def is_cleared(board: list[list[int]]) -> bool:
    return all(cell == EMPTY for row in board for cell in row)


def shuffle_board(board: list[list[int]], rng: random.Random | None = None) -> list[list[int]]:
    """只打乱非空格子的值，空格位置保持不变；结果必须仍有可用匹配，否则 ValueError。"""
    rng = rng or random.Random()
    rows, cols = len(board), len(board[0])

    # 记录非空位置 + 非空值（0 的位置模式必须不变）
    positions = [(r, c) for r in range(rows) for c in range(cols) if board[r][c] != EMPTY]
    values = [board[r][c] for r, c in positions]
    if len(values) < 2:
        raise ValueError("剩余棋子不足，无法重排")

    for _ in range(200):
        rng.shuffle(values)
        new = [row[:] for row in board]
        for (r, c), v in zip(positions, values):
            new[r][c] = int(v)
        if has_available_move(new):
            return new
    raise ValueError("无法生成包含可用匹配的棋盘")


def get_hint(board: list[list[int]]) -> tuple[tuple[int, int], tuple[int, int]] | None:
    """返回一对可消除坐标 ((r1,c1),(r2,c2))，无解返回 None。"""
    rows, cols = len(board), len(board[0])
    by_value: dict[int, list[tuple[int, int]]] = {}
    for r in range(rows):
        for c in range(cols):
            v = board[r][c]
            if v != EMPTY:
                by_value.setdefault(v, []).append((r, c))
    for cells in by_value.values():
        for i in range(len(cells)):
            for j in range(i + 1, len(cells)):
                if find_path(board, cells[i], cells[j]) is not None:
                    return (cells[i], cells[j])
    return None


# 延迟导入避免与 pathfinder 循环依赖
from .pathfinder import find_path, has_available_move  # noqa: E402