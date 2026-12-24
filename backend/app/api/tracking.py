"""Live order tracking. Each new status is pushed as a server-sent event."""

import asyncio
import uuid
from collections.abc import AsyncIterator

from anyio import to_thread
from fastapi import APIRouter
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app import clock, db
from app.api.deps import Token
from app.errors import DomainError
from app.schemas import OrderOut
from app.services import auth, orders

router = APIRouter(prefix="/api/orders", tags=["orders"])

CHECK_EVERY = 2  # seconds
PING_EVERY = 7  # checks, so that proxies don't close a quiet connection


def _look(token: str, order_id: uuid.UUID) -> OrderOut:
    """Signs in again every time, so logging out also ends the stream."""
    now = clock.get_now()
    with Session(db.get_engine()) as session:
        user = auth.authenticate(session, token, now)
        return orders.track_order(session, user, order_id, now)


@router.get("/{order_id}/events")
async def follow_order(order_id: uuid.UUID, token: Token):
    """Sends `order` now and after every change, and ends when the order does."""
    order = await to_thread.run_sync(_look, token, order_id)  # errors come first

    async def stream() -> AsyncIterator[str]:
        latest, sent, checks = order, None, 0
        while True:
            if latest.status != sent:
                yield f"event: order\ndata: {latest.model_dump_json()}\n\n"
                sent = latest.status
            elif checks % PING_EVERY == 0:
                yield ": ping\n\n"
            if sent in orders.FINISHED:
                return
            await asyncio.sleep(CHECK_EVERY)
            checks += 1
            try:
                latest = await to_thread.run_sync(_look, token, order_id)
            except DomainError:  # logged out
                return

    return StreamingResponse(
        stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"},
    )
