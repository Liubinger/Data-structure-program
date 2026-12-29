"""SQLite connection and schema helpers for the backend."""

from __future__ import annotations

import os
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator


def database_path() -> Path:
    configured = os.environ.get("LINKUP_DATABASE_PATH")
    if configured:
        return Path(configured).expanduser().resolve()
    return Path(__file__).resolve().parent / "linkup.sqlite3"


def connect() -> sqlite3.Connection:
    path = database_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(path, timeout=10, isolation_level=None)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    connection.execute("PRAGMA busy_timeout = 10000")
    return connection


@contextmanager
def transaction(*, immediate: bool = True) -> Iterator[sqlite3.Connection]:
    connection = connect()
    try:
        connection.execute("BEGIN IMMEDIATE" if immediate else "BEGIN")
        yield connection
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def init_database() -> None:
    with transaction() as connection:
        connection.executescript(
            """
            CREATE TABLE IF NOT EXISTS player_sessions (
                id TEXT PRIMARY KEY,
                nickname TEXT NOT NULL,
                token_hash TEXT NOT NULL UNIQUE,
                created_at REAL NOT NULL,
                expires_at REAL NOT NULL,
                revoked_at REAL
            );

            CREATE TABLE IF NOT EXISTS games (
                id TEXT PRIMARY KEY,
                session_id TEXT NOT NULL REFERENCES player_sessions(id),
                difficulty TEXT NOT NULL CHECK (difficulty IN ('easy', 'normal')),
                board_json TEXT NOT NULL,
                score INTEGER NOT NULL DEFAULT 0 CHECK (score >= 0),
                started_at REAL NOT NULL,
                deadline_at REAL NOT NULL,
                status TEXT NOT NULL CHECK (status IN ('playing', 'won', 'lost')),
                hints_left INTEGER NOT NULL CHECK (hints_left >= 0),
                shuffles_left INTEGER NOT NULL CHECK (shuffles_left >= 0),
                revision INTEGER NOT NULL CHECK (revision >= 0)
            );

            CREATE INDEX IF NOT EXISTS games_session_status
                ON games(session_id, status, started_at);

            CREATE TABLE IF NOT EXISTS scores (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                session_id TEXT NOT NULL REFERENCES player_sessions(id),
                nickname TEXT NOT NULL,
                difficulty TEXT NOT NULL CHECK (difficulty IN ('easy', 'normal')),
                score INTEGER NOT NULL CHECK (score >= 0),
                elapsed_seconds INTEGER NOT NULL CHECK (elapsed_seconds >= 0),
                achieved_at REAL NOT NULL,
                UNIQUE(session_id, difficulty)
            );

            CREATE INDEX IF NOT EXISTS scores_ranking
                ON scores(difficulty, score DESC, elapsed_seconds ASC, achieved_at ASC, id ASC);
            """
        )
