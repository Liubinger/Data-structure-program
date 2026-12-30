from __future__ import annotations

from collections import deque

EMPTY = 0
# 四方向：上右下左
_DIRS = [(-1, 0), (0, 1), (1, 0), (0, -1)]


def _with_border(board: list[list[int]]) -> list[list[int]]:
    """内部搜索需要外圈一圈空格，允许路径绕出棋盘边界。坐标统一 +1 平移。"""
    cols = len(board[0])
    top = [EMPTY] * (cols + 2)
    return [top] + [[EMPTY] + row + [EMPTY] for row in board] + [top]


def find_path(board: list[list[int]], p1: tuple[int, int], p2: tuple[int, int]) -> list[tuple[int, int]] | None:
    """最多两次转弯的连接路径。返回不含边框的坐标序列 [p1, ...拐点..., p2]，不通返回 None。"""
    if p1 == p2:
        return None
    if board[p1[0]][p1[1]] == EMPTY or board[p1[0]][p1[1]] != board[p2[0]][p2[1]]:
        return None

    grid = _with_border(board)
    sr, sc = p1[0] + 1, p1[1] + 1
    tr, tc = p2[0] + 1, p2[1] + 1
    rows, cols = len(grid), len(grid[0])

    # BFS 状态 (r, c, dir, turns)；判重 key 必须是 (r,c,dir)，否则漏解
    start = (sr, sc, -1, 0)
    q = deque([start])
    # parent 用于回溯拐点：key=(r,c,dir) -> (pr,pc,pdir)
    parent = {(sr, sc, -1): None}
    best_turns = {(sr, sc, d): 0 for d in range(4)}

    while q:
        r, c, d, turns = q.popleft()
        if (r, c) == (tr, tc):
            return _reconstruct(parent, r, c, d)
        for nd in range(4):
            nturns = turns if nd == d or d == -1 else turns + 1
            if nturns > 2:
                continue
            nr, nc = r + _DIRS[nd][0], c + _DIRS[nd][1]
            if not (0 <= nr < rows and 0 <= nc < cols):
                continue
            # 终点可进入（即使非空），其余只能走空格
            if (nr, nc) != (tr, tc) and grid[nr][nc] != EMPTY:
                continue
            key = (nr, nc, nd)
            if key in parent:
                continue
            parent[key] = (r, c, d)
            q.append((nr, nc, nd, nturns))
    return None


def _reconstruct(parent, r, c, d) -> list[tuple[int, int]]:
    """回溯路径，压缩掉共线中间点，只保留拐点，再平移回无边框坐标。"""
    pts = []
    cur = (r, c, d)
    while cur is not None:
        pts.append((cur[0], cur[1]))
        cur = parent.get(cur)
    pts.reverse()
    # 去共线
    simplified = [pts[0]]
    for i in range(1, len(pts) - 1):
        a, b, c = pts[i - 1], pts[i], pts[i + 1]
        if (a[0] == b[0] == c[0]) or (a[1] == b[1] == c[1]):
            continue
        simplified.append(b)
    simplified.append(pts[-1])
    return [(r - 1, c - 1) for r, c in simplified]


def has_available_move(board: list[list[int]]) -> bool:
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
                    return True
    return False


def get_hint_exists(board: list[list[int]]) -> bool:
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
                    return True
    return False