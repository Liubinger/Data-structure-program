"""Temporary player sessions and bearer-token validation."""

from __future__ import annotations

import hashlib
import re
import secrets
import time
import uuid
from typing import Any

from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from backend.database import transaction

SESSION_LIFETIME_SECONDS = 24 * 60 * 60
_bearer = HTTPBearer(auto_error=False)
_CONTROL_CHARACTERS = re.compile(r"[\x00-\x1f\x7f-\x9f]")


def normalize_nickname(nickname: str) -> str:
    value = nickname.strip()
    if not 1 <= len(value) <= 20 or _CONTROL_CHARACTERS.search(value):
        raise HTTPException(status_code=400, detail={"code": "INVALID_INPUT", "message": "昵称须为 1–20 个可显示字符"})
    return value


def _token_digest(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def require_session(connection: Any, session_id: str, now: float) -> Any:
    """Recheck the session inside the transaction that reads or changes its game."""
    row = connection.execute(
        "SELECT id, nickname FROM player_sessions "
        "WHERE id = ? AND revoked_at IS NULL AND expires_at > ?",
        (session_id, now),
    ).fetchone()
    if row is None:
        raise HTTPException(status_code=401, detail={"code": "UNAUTHORIZED", "message": "临时会话无效或已过期"})
    return row


def create_session(nickname: str) -> tuple[str, str]:
    display_name = normalize_nickname(nickname)
    token = secrets.token_urlsafe(32)
    now = time.time()
    session_id = f"p_{uuid.uuid4().hex}"
    with transaction() as connection:
        connection.execute(
            "INSERT INTO player_sessions (id, nickname, token_hash, created_at, expires_at) VALUES (?, ?, ?, ?, ?)",
            (session_id, display_name, _token_digest(token), now, now + SESSION_LIFETIME_SECONDS),
        )
    return token, display_name


def current_session(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
) -> dict[str, str]:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(status_code=401, detail={"code": "UNAUTHORIZED", "message": "请先登录"})

    now = time.time()
    with transaction(immediate=False) as connection:
        row = connection.execute(
            "SELECT id, nickname FROM player_sessions "
            "WHERE token_hash = ? AND revoked_at IS NULL AND expires_at > ?",
            (_token_digest(credentials.credentials), now),
        ).fetchone()
    if row is None:
        raise HTTPException(status_code=401, detail={"code": "UNAUTHORIZED", "message": "临时会话无效或已过期"})
    return {"id": row["id"], "nickname": row["nickname"]}


def revoke_session(session_id: str) -> None:
    with transaction() as connection:
        connection.execute(
            "UPDATE player_sessions SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL",
            (time.time(), session_id),
        )
