"""最多两次转弯的路径搜索。"""

from collections import deque
from typing import List, Optional, Tuple

EMPTY = 0
MAX_TURNS = 2

# 方向: 0=上, 1=下, 2=左, 3=右
DIRS = [(-1, 0), (1, 0), (0, -1), (0, 1)]


def _in_bounds(r: int, c: int, rows: int, cols: int) -> bool:
    return 0 <= r < rows and 0 <= c < cols


def _is_passable(board: List[List[int]], r: int, c: int) -> bool:
    """棋盘外圈（已预留空边）和空格可通过。"""
    return board[r][c] == EMPTY


def find_path(
    board: List[List[int]],
    start: Tuple[int, int],
    end: Tuple[int, int],
) -> Optional[List[Tuple[int, int]]]:
    """
    寻找 start 到 end 的路径，拐点不超过 2 个。
    返回完整路径（含起终点），无解返回 None。
    要求 board 已在外圈预留至少一圈 EMPTY 边界。
    """
    rows, cols = len(board), len(board[0])
    sr, sc = start
    er, ec = end

    if not (_in_bounds(sr, sc, rows, cols) and _in_bounds(er, ec, rows, cols)):
        return None
    if board[sr][sc] == EMPTY or board[er][ec] == EMPTY:
        return None
    if (sr, sc) == (er, ec):
        return None

    # 状态: (r, c, direction, turns, path)
    # 起点方向用 -1 表示尚未确定方向
    queue = deque()
    for d, (dr, dc) in enumerate(DIRS):
        nr, nc = sr + dr, sc + dc
        if _in_bounds(nr, nc, rows, cols) and _is_passable(board, nr, nc):
            queue.append((nr, nc, d, 0, [(sr, sc), (nr, nc)]))

    # visited: (r, c, direction) -> 最小转弯数
    visited = {}
    for nr, nc, d, turns, _ in queue:
        key = (nr, nc, d)
        if key not in visited or turns < visited[key]:
            visited[key] = turns

    while queue:
        r, c, d, turns, path = queue.popleft()

        if (r, c) == (er, ec):
            return path

        for nd, (dr, dc) in enumerate(DIRS):
            nr, nc = r + dr, c + dc
            if not _in_bounds(nr, nc, rows, cols):
                continue

            # 终点格可以通过（虽然它不是 EMPTY）
            if (nr, nc) != (er, ec) and not _is_passable(board, nr, nc):
                continue

            nt = turns + (0 if nd == d else 1)
            if nt > MAX_TURNS:
                continue

            key = (nr, nc, nd)
            if key in visited and visited[key] <= nt:
                continue
            visited[key] = nt
            queue.append((nr, nc, nd, nt, path + [(nr, nc)]))

    return None


def can_link(
    board: List[List[int]],
    start: Tuple[int, int],
    end: Tuple[int, int],
) -> bool:
    """快速判定两个格子能否连接（不返回路径）。"""
    return find_path(board, start, end) is not None