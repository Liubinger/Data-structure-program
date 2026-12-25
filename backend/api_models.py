"""Validated request models for the public HTTP API."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, StrictInt, StrictStr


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


class RankingQuery(BaseModel):
    difficulty: Literal["easy", "normal"]
