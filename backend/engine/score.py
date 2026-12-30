from __future__ import annotations

POINTS_PER_PAIR = 10   # ← 占位规则，见下方"冲突说明"


def calculate_score(current_score: int) -> int:
    """B 侧调用形式为 calculate_score(row['score']) -> 新总分。"""
    return int(current_score) + POINTS_PER_PAIR