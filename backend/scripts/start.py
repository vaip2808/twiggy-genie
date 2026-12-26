"""Start the deployed app: update the tables, load the dataset once, then serve.

Free hosts have no separate release step. One process does it all, because starting
Python several times is slow on a small server.
"""

import os

import uvicorn
from alembic.config import Config
from sqlalchemy.orm import Session

from alembic import command
from app.config import BACKEND_DIR
from app.db import get_engine
from scripts.demo import add_demo_users
from scripts.seed import seed_if_empty


def main() -> None:
    command.upgrade(Config(BACKEND_DIR / "alembic.ini"), "head")
    with Session(get_engine()) as session, session.begin():
        seed_if_empty(session)
        add_demo_users(session)
    port = int(os.environ.get("PORT", "8000"))
    uvicorn.run(
        "app.main:app",
        host="0.0.0.0",
        port=port,
        timeout_graceful_shutdown=5,  # open tracking streams would wait forever
    )


if __name__ == "__main__":
    main()
