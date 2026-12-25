"""HTTP routes for the FastAPI application."""

from fastapi import APIRouter, Depends, Query, status

from backend import game_service
from backend.api_models import CreateGameRequest, LoginRequest, MatchRequest, RevisionRequest
from backend.session import create_session, current_session, revoke_session

router = APIRouter(prefix="/api")


@router.post("/login")
def login(body: LoginRequest) -> dict[str, str]:
    token, nickname = create_session(body.nickname)
    return {"token": token, "nickname": nickname}


@router.post("/logout")
def logout(session: dict[str, str] = Depends(current_session)) -> dict[str, bool]:
    revoke_session(session["id"])
    return {"success": True}


@router.post("/games", status_code=status.HTTP_201_CREATED)
def create_game(
    body: CreateGameRequest,
    session: dict[str, str] = Depends(current_session),
) -> dict[str, object]:
    return {"state": game_service.create_game(session["id"], body.difficulty)}


@router.get("/games/active")
def active_game(session: dict[str, str] = Depends(current_session)) -> dict[str, object]:
    return {"state": game_service.get_active_game(session["id"])}


@router.get("/games/{game_id}")
def get_game(game_id: str, session: dict[str, str] = Depends(current_session)) -> dict[str, object]:
    return {"state": game_service.get_game(session["id"], game_id)}


@router.post("/games/{game_id}/match")
def match_game(
    game_id: str,
    body: MatchRequest,
    session: dict[str, str] = Depends(current_session),
) -> dict[str, object]:
    return game_service.match(
        session["id"],
        session["nickname"],
        game_id,
        body.p1.model_dump(),
        body.p2.model_dump(),
        body.revision,
    )


@router.post("/games/{game_id}/hint")
def hint_game(
    game_id: str,
    body: RevisionRequest,
    session: dict[str, str] = Depends(current_session),
) -> dict[str, object]:
    return game_service.hint(session["id"], game_id, body.revision)


@router.post("/games/{game_id}/shuffle")
def shuffle_game(
    game_id: str,
    body: RevisionRequest,
    session: dict[str, str] = Depends(current_session),
) -> dict[str, object]:
    return game_service.shuffle(session["id"], game_id, body.revision)


@router.post("/games/{game_id}/abandon")
def abandon_game(
    game_id: str,
    body: RevisionRequest,
    session: dict[str, str] = Depends(current_session),
) -> dict[str, object]:
    return game_service.abandon(session["id"], game_id, body.revision)


@router.get("/ranking")
def ranking(difficulty: str = Query(...)) -> dict[str, object]:
    return game_service.get_ranking(difficulty)
