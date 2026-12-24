"""Order updates over a real connection."""

import json
import uuid
from datetime import timedelta

import httpx
import pytest

from app.api import tracking


@pytest.fixture
def shop(server, token_for, monkeypatch):
    monkeypatch.setattr(tracking, "CHECK_EVERY", 0.05)
    base = server.url.replace("/mcp", "/api")

    class Shop:
        def __init__(self):
            self.headers = {"Authorization": f"Bearer {token_for()}"}

        def send(self, method, path, body=None):
            return httpx.request(
                method, base + path, headers=self.headers, json=body, timeout=10
            )

        def order(self):
            self.send("POST", "/cart/items", {"dish_id": "D0001"})
            shown = self.send("POST", "/orders/preview").json()
            body = {"confirmation_id": shown["confirmation_id"]}
            return self.send("POST", "/orders", body).json()["id"]

        def follow(self, order_id):
            url = f"{base}/orders/{order_id}/events"
            return httpx.stream("GET", url, headers=self.headers, timeout=10)

    return Shop


def statuses(response):
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/event-stream")
    for line in response.iter_lines():
        if line.startswith("data: "):
            yield json.loads(line.removeprefix("data: "))["status"]


def test_every_status_is_pushed_and_then_it_ends(server, shop):
    user = shop()
    with user.follow(user.order()) as response:
        seen = []
        for status in statuses(response):
            seen.append(status)
            order = user.send("GET", "/orders?limit=1").json()["orders"][0]
            assert order["status"] == status
            while status != "DELIVERED" and order["status"] == status:
                server.now += timedelta(seconds=5)  # never skips a status
                order = user.send("GET", "/orders?limit=1").json()["orders"][0]
    assert seen == ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"]


def test_cancelling_is_pushed(server, shop):
    user = shop()
    order_id = user.order()
    with user.follow(order_id) as response:
        updates = statuses(response)
        assert next(updates) == "PLACED"
        user.send("POST", f"/orders/{order_id}/cancel")
        assert list(updates) == ["CANCELLED"]


def test_logging_out_ends_the_stream(server, shop):
    user = shop()
    with user.follow(user.order()) as response:
        updates = statuses(response)
        next(updates)
        user.send("POST", "/auth/logout")
        assert list(updates) == []


def test_orders_are_private(server, shop):
    order_id = shop().order()
    for user, wanted in ((shop(), order_id), (shop(), uuid.uuid4())):
        with user.follow(wanted) as response:
            assert response.status_code == 404
    stranger = shop()
    stranger.headers = {}
    with stranger.follow(order_id) as response:
        assert response.status_code == 401
