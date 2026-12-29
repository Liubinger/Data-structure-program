"""HTTP routes for the FastAPI application."""

from fastapi import APIRouter, Depends, Query, status

from backend import game_service
from backend.api_models import (
    ActiveResult, CreateGameRequest, HintResult, LoginRequest, LoginResult,
    LogoutResult, MatchRequest, MatchResult, RankingResult, RevisionRequest, StateResult,
)
from backend.session import create_session, current_session, revoke_session

router = APIRouter(prefix="/api")


@router.post("/login", response_model=LoginResult)
def login(body: LoginRequest) -> dict[str, str]:
    token, nickname = create_session(body.nickname)
    return {"token": token, "nickname": nickname}


@router.post("/logout", response_model=LogoutResult)
def logout(session: dict[str, str] = Depends(current_session)) -> dict[str, bool]:
    revoke_session(session["id"])
    return {"success": True}


@router.post("/games", status_code=status.HTTP_201_CREATED, response_model=StateResult)
def create_game(
    body: CreateGameRequest,
    session: dict[str, str] = Depends(current_session),
) -> dict[str, object]:
    return {"state": game_service.create_game(session["id"], body.difficulty)}


@router.get("/games/active", response_model=ActiveResult)
def active_game(session: dict[str, str] = Depends(current_session)) -> dict[str, object]:
    return {"state": game_service.get_active_game(session["id"])}


@router.get("/games/{game_id}", response_model=StateResult)
def get_game(game_id: str, session: dict[str, str] = Depends(current_session)) -> dict[str, object]:
    return {"state": game_service.get_game(session["id"], game_id)}


@router.post("/games/{game_id}/match", response_model=MatchResult)
def match_game(
    game_id: str,
    body: MatchRequest,
    session: dict[str, str] = Depends(current_session),
) -> dict[str, object]:
    return game_service.match(
        session["id"],
        game_id,
        body.p1.model_dump(),
        body.p2.model_dump(),
        body.revision,
    )


@router.post("/games/{game_id}/hint", response_model=HintResult)
def hint_game(
    game_id: str,
    body: RevisionRequest,
    session: dict[str, str] = Depends(current_session),
) -> dict[str, object]:
    return game_service.hint(session["id"], game_id, body.revision)


@router.post("/games/{game_id}/shuffle", response_model=StateResult)
def shuffle_game(
    game_id: str,
    body: RevisionRequest,
    session: dict[str, str] = Depends(current_session),
) -> dict[str, object]:
    return game_service.shuffle(session["id"], game_id, body.revision)


@router.post("/games/{game_id}/abandon", response_model=StateResult)
def abandon_game(
    game_id: str,
    body: RevisionRequest,
    session: dict[str, str] = Depends(current_session),
) -> dict[str, object]:
    return game_service.abandon(session["id"], game_id, body.revision)


@router.get("/ranking", response_model=RankingResult)
def ranking(difficulty: str = Query(...)) -> dict[str, object]:
    return game_service.get_ranking(difficulty)
