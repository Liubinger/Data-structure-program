"""游戏状态管理：计分、提示、胜负判定。"""

from typing import List, Tuple, Optional
from .board import (
    create_board, remove_pair, shuffle_board,
    is_cleared, find_all_matches, has_any_match,
)
from .pathfinder import find_path, EMPTY


class EngineGame:
    """一局连连看的引擎状态。后端负责持久化，引擎负责规则计算。"""

    def __init__(self, difficulty: str = "normal", seed: Optional[int] = None):
        self.difficulty = difficulty
        self.board = create_board(difficulty, seed)
        self.score = 0
        self.combo = 0            # 连续消除计数
        self.hints_used = 0
        self.shuffles_used = 0
        self.total_pairs = self._count_pairs()
        self.remaining_pairs = self.total_pairs

    def _count_pairs(self) -> int:
        rows, cols = len(self.board), len(self.board[0])
        count = 0
        for r in range(1, rows - 1):
            for c in range(1, cols - 1):
                if self.board[r][c] != EMPTY:
                    count += 1
        return count // 2

    def try_link(
        self, a: Tuple[int, int], b: Tuple[int, int]
    ) -> Tuple[bool, Optional[List[Tuple[int, int]]], str]:
        """
        尝试消除一对。
        返回 (是否成功, 路径或None, 失败原因)。
        """
        if a == b:
            return False, None, "不能选择同一个格子"

        ra, ca = a
        rb, cb = b
        rows, cols = len(self.board), len(self.board[0])
        if not (0 <= ra < rows and 0 <= ca < cols and 0 <= rb < rows and 0 <= cb < cols):
            return False, None, "坐标越界"

        if self.board[ra][ca] == EMPTY or self.board[rb][cb] == EMPTY:
            return False, None, "空格不能消除"

        if self.board[ra][ca] != self.board[rb][cb]:
            return False, None, "图案不同"

        path = find_path(self.board, a, b)
        if path is None:
            return False, None, "路径不通（超过两次转弯或受阻）"

        # 消除并计分
        remove_pair(self.board, a, b)
        self.remaining_pairs -= 1
        self.combo += 1

        # 计分规则：基础 10 分，连击加成（连续消除每次 +5，上限 +30）
        base = 10
        combo_bonus = min((self.combo - 1) * 5, 30)
        self.score += base + combo_bonus

        return True, path, ""

    def use_hint(self) -> Optional[Tuple[Tuple[int, int], Tuple[int, int]]]:
        """返回一对可消除的格子，没有则返回 None。"""
        matches = find_all_matches(self.board)
        if not matches:
            return None
        self.hints_used += 1
        # 提示扣分（最低不低于 0）
        self.score = max(0, self.score - 2)
        return matches[0]

    def use_shuffle(self) -> bool:
        """重排棋盘。返回是否成功（重排后仍有解）。"""
        self.shuffles_used += 1
        self.combo = 0  # 重排打断连击
        ok = shuffle_board(self.board)
        if not ok:
            return False
        return True

    def is_win(self) -> bool:
        return is_cleared(self.board)

    def is_deadlock(self) -> bool:
        """棋盘未清空但无任何可消除对。"""
        if self.is_win():
            return False
        return not has_any_match(self.board)

    def get_state(self) -> dict:
        """返回可序列化的状态快照，供后端存储或前端展示。"""
        return {
            "difficulty": self.difficulty,
            "board": self.board,
            "score": self.score,
            "combo": self.combo,
            "remaining_pairs": self.remaining_pairs,
            "hints_used": self.hints_used,
            "shuffles_used": self.shuffles_used,
            "is_win": self.is_win(),
            "is_deadlock": self.is_deadlock(),
        }