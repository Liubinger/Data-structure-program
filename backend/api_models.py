"""Validated request models for the public HTTP API."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, StrictInt, StrictStr, model_validator


class StrictRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")


class LoginRequest(StrictRequest):
    nickname: StrictStr


class CreateGameRequest(StrictRequest):
    difficulty: Literal["easy", "normal"]


class Coordinate(StrictRequest):
    row: StrictInt = Field(ge=0)
    col: StrictInt = Field(ge=0)


class MatchRequest(StrictRequest):
    p1: Coordinate
    p2: Coordinate
    revision: StrictInt = Field(ge=0)


class RevisionRequest(StrictRequest):
    revision: StrictInt = Field(ge=0)


class LoginResult(BaseModel):
    token: str
    nickname: str


class LogoutResult(BaseModel):
    success: Literal[True]


class GameState(BaseModel):
    game_id: StrictStr
    difficulty: Literal["easy", "normal"]
    board: list[list[StrictInt]]
    score: StrictInt = Field(ge=0)
    remaining_seconds: StrictInt = Field(ge=0)
    status: Literal["playing", "won", "lost"]
    hints_left: StrictInt = Field(ge=0, le=3)
    shuffles_left: StrictInt = Field(ge=0, le=2)
    revision: StrictInt = Field(ge=0)

    @model_validator(mode="after")
    def validate_snapshot(self) -> "GameState":
        size, seconds = (6, 180) if self.difficulty == "easy" else (8, 240)
        if not self.game_id.strip() or self.remaining_seconds > seconds:
            raise ValueError("Invalid game ID or remaining time")
        if len(self.board) != size or any(len(row) != size for row in self.board):
            raise ValueError("Board dimensions do not match difficulty")
        cells = [cell for row in self.board for cell in row]
        if any(cell < 0 or cell > 2**53 - 1 for cell in cells):
            raise ValueError("Tiles must be nonnegative JavaScript safe integers")
        if len(set(cells) - {0}) > size:
            raise ValueError("Too many tile types")
        return self


class StateResult(BaseModel):
    state: GameState


class ActiveResult(BaseModel):
    state: GameState | None


class PathPoint(BaseModel):
    # Intermediate turning points may be one cell outside the board.
    row: StrictInt
    col: StrictInt


class MatchResult(StateResult):
    matched: bool
    path: list[PathPoint] | None
    reshuffled: bool

    @model_validator(mode="after")
    def validate_path(self) -> "MatchResult":
        if not self.matched:
            if self.path is not None or self.reshuffled:
                raise ValueError("Unmatched moves cannot return a path or shuffle")
            return self
        if self.path is None or not 2 <= len(self.path) <= 4:
            raise ValueError("Expected endpoints and at most two turning points")
        size = len(self.state.board)
        for i, point in enumerate(self.path):
            margin = 1 if 0 < i < len(self.path) - 1 else 0
            if not (-margin <= point.row < size + margin and -margin <= point.col < size + margin):
                raise ValueError("Path point outside allowed bounds")
        for a, b in zip(self.path, self.path[1:]):
            if (a.row == b.row) == (a.col == b.col):
                raise ValueError("Path segments must be nonzero and orthogonal")
        return self


class HintResult(StateResult):
    pair: tuple[Coordinate, Coordinate]

    @model_validator(mode="after")
    def validate_pair(self) -> "HintResult":
        size = len(self.state.board)
        a, b = self.pair
        if a == b or any(p.row >= size or p.col >= size for p in self.pair):
            raise ValueError("Hint endpoints must be distinct and inside the board")
        if not self.state.board[a.row][a.col] or self.state.board[a.row][a.col] != self.state.board[b.row][b.col]:
            raise ValueError("Hint endpoints must contain matching tiles")
        return self


class RankingItem(BaseModel):
    rank: StrictInt = Field(ge=1)
    nickname: str
    score: StrictInt = Field(ge=0)
    elapsed_seconds: StrictInt = Field(ge=0)


class RankingResult(BaseModel):
    difficulty: Literal["easy", "normal"]
    items: list[RankingItem] = Field(max_length=50)
