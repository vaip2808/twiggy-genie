"""The usual order: a suggestion from past orders, checked against today's rules."""

from datetime import timedelta

import pytest

from app.models import Dish
from tests import test_catalog
from tests.conftest import ist
from tests.test_orders import place, ready

DISHES = {d["id"]: d for d in test_catalog.DISHES}
RESTAURANTS = {r["id"]: r for r in test_catalog.RESTAURANTS}
NONE = {
    "restaurant": None,
    "times_ordered": 0,
    "items": [],
    "total": 0,
    "can_order_now": False,
}
R001 = [d for d in DISHES.values() if d["restaurant_id"] == "R001"]
OTHER = next(
    d
    for d in DISHES.values()
    if d["restaurant_id"] != "R001"
    and RESTAURANTS[d["restaurant_id"]]["city"] == "Bengaluru"
    and RESTAURANTS[d["restaurant_id"]]["is_open"]
)


@pytest.fixture
def order(client, clock):
    def _order(headers, dish_id="D0001", quantity=1):
        clock.now += timedelta(minutes=1)
        placed = place(client, headers, ready(client, headers, dish_id, quantity))
        assert placed.status_code == 201, placed.text
        return placed.json()

    return _order


def usual(client, headers):
    response = client.get("/api/orders/usual", headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


def test_needs_two_orders_from_one_restaurant(client, login_as, order):
    headers = login_as()
    assert usual(client, headers) == NONE
    order(headers)
    order(headers, OTHER["id"])
    assert usual(client, headers) == NONE
    order(headers)
    found = usual(client, headers)
    assert found["restaurant"]["id"] == "R001"
    assert "description" not in found["restaurant"]
    assert (found["times_ordered"], found["can_order_now"]) == (2, True)
    assert [(i["dish_id"], i["quantity"]) for i in found["items"]] == [("D0001", 1)]
    assert found["total"] == DISHES["D0001"]["price"]


def test_the_most_repeated_basket_wins_then_the_newest(client, login_as, order):
    headers = login_as()
    second = R001[1]["id"]
    order(headers, "D0001", 2)
    order(headers, second)
    assert usual(client, headers)["items"][0]["dish_id"] == second  # newest
    order(headers, "D0001", 2)
    order(headers, second, 3)
    item = usual(client, headers)["items"][0]
    assert (item["dish_id"], item["quantity"]) == ("D0001", 2)


def test_cancelled_orders_do_not_count(client, login_as, order):
    headers = login_as()
    order(headers)
    cancelled = order(headers)
    url = f"/api/orders/{cancelled['id']}/cancel"
    assert client.post(url, headers=headers).status_code == 200
    assert usual(client, headers) == NONE


def test_uses_todays_price_profile_and_hours(client, login_as, order, db, clock):
    allergen = DISHES["D0001"]["allergens"]
    headers = login_as()
    order(headers)
    order(headers)
    db.get(Dish, "D0001").price = 999
    db.commit()
    assert usual(client, headers)["total"] == 999
    clock.now = ist(4)
    assert usual(client, headers)["can_order_now"] is False
    clock.now = ist(20)
    db.get(Dish, "D0001").allergens = [*allergen, "peanut"]
    db.commit()
    client.patch("/api/profile", headers=headers, json={"allergens": ["peanut"]})
    found = usual(client, headers)
    assert found["items"][0]["blocked_reasons"] == ["allergen:peanut"]
    assert found["can_order_now"] is False
    # It is only a suggestion, so the cart still refuses it.
    body = {"dish_id": "D0001"}
    refused = client.post("/api/cart/items", headers=headers, json=body)
    assert refused.json()["error"]["code"] == "dish_blocked"


def test_is_private_and_only_for_the_current_city(client, login_as, order):
    headers = login_as()
    order(headers)
    order(headers)
    assert usual(client, login_as()) == NONE
    client.patch("/api/profile", headers=headers, json={"city": "Pune"})
    assert usual(client, headers) == NONE
    assert client.get("/api/orders/usual").status_code == 401
