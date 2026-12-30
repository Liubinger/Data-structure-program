"""游戏引擎公共接口。B 侧通过 getattr(engine, name) 调用，名字必须与下表完全一致。"""
from __future__ import annotations

from .board import generate_board, remove_pair, is_cleared, shuffle_board, get_hint
from .pathfinder import find_path, has_available_move
from .score import calculate_score

__all__ = [
    "generate_board",
    "find_path",
    "get_hint",
    "calculate_score",
    "remove_pair",
    "is_cleared",
    "has_available_move",
    "shuffle_board",
]