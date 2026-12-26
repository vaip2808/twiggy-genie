"""Past orders, and putting one back in the cart."""

import uuid
from datetime import timedelta

import pytest

from app.agent.trace import describe
from app.models import Dish
from tests.conftest import ist
from tests.test_cart import EMPTY, add, error
from tests.test_catalog import DISHES, RESTAURANTS
from tests.test_orders import order_count, place, preview, ready
from tests.test_usual import OTHER, R001

WITH_ALLERGEN = next(d for d in R001[1:] if d["allergens"])
SECOND = WITH_ALLERGEN["id"]


def again(client, headers, order_id, **body):
    return client.post(f"/api/orders/{order_id}/again", headers=headers, json=body)


def cart(client, headers):
    return client.get("/api/cart", headers=headers).json()


@pytest.fixture
def past(client, login_as):
    """A user with one order: 2 of D0001 and 1 of another dish."""

    def _past(**profile):
        headers = login_as(**profile)
        add(client, headers, SECOND)
        placed = place(client, headers, ready(client, headers, "D0001", 2))
        assert placed.status_code == 201, placed.text
        return headers, placed.json()

    return _past


def test_history_is_newest_first_in_pages_and_private(client, past, login_as, clock):
    headers, first = past()
    clock.now += timedelta(minutes=2)
    second = place(client, headers, ready(client, headers)).json()

    def get(query, who):
        return client.get(f"/api/orders?{query}", headers=who).json()

    page = get("limit=1", headers)
    assert (page["total"], [o["id"] for o in page["orders"]]) == (2, [second["id"]])
    page = get("limit=1&offset=1", headers)
    assert [o["id"] for o in page["orders"]] == [first["id"]]
    cuisine = next(r["cuisine"] for r in RESTAURANTS if r["id"] == "R001")
    assert page["orders"][0]["cuisine"] == cuisine
    assert get("limit=9", login_as())["orders"] == []


def test_again_fills_the_cart_at_todays_price_and_orders_nothing(client, past, db):
    headers, order = past()
    db.get(Dish, "D0001").price = 100
    db.commit()
    before = order_count(db)
    filled = again(client, headers, order["id"])
    assert filled.status_code == 200, filled.text
    quantities = {i["dish_id"]: i["quantity"] for i in filled.json()["items"]}
    assert quantities == {"D0001": 2, SECOND: 1}
    assert filled.json()["total"] == 200 + WITH_ALLERGEN["price"]
    assert filled.json() == cart(client, headers)
    assert order_count(db) == before
    confirmation = preview(client, headers).json()["confirmation_id"]
    assert place(client, headers, confirmation).status_code == 201


def test_again_asks_before_replacing_a_cart(client, past):
    headers, order = past()
    add(client, headers, OTHER["id"])
    confirmation = preview(client, headers).json()["confirmation_id"]
    before = cart(client, headers)
    error(again(client, headers, order["id"]), 409, "cart_not_empty")
    assert cart(client, headers) == before
    replaced = again(client, headers, order["id"], replace_cart=True).json()
    assert replaced["restaurant"]["id"] == "R001"
    assert len(replaced["items"]) == 2
    # The old preview can't be used for the new cart.
    error(place(client, headers, confirmation), 409, "confirmation_outdated")


def test_again_can_replace_a_cart_with_the_same_dishes(client, past):
    headers, order = past()
    add(client, headers, "D0001", 5)
    replaced = again(client, headers, order["id"], replace_cart=True).json()
    assert {i["dish_id"]: i["quantity"] for i in replaced["items"]}["D0001"] == 2


def test_again_adds_nothing_if_one_dish_no_longer_fits(client, past):
    allergen = WITH_ALLERGEN["allergens"][0]
    headers, order = past()
    add(client, headers, OTHER["id"])
    before = cart(client, headers)
    allergies = {"allergens": [allergen]}
    client.patch("/api/profile", headers=headers, json=allergies)
    refused = again(client, headers, order["id"], replace_cart=True)
    details = error(refused, 409, "dish_blocked")["details"]
    assert details["reasons"] == [f"allergen:{allergen}"]
    after = cart(client, headers)
    assert [i["dish_id"] for i in after["items"]] == [
        i["dish_id"] for i in before["items"]
    ]


def test_again_respects_hours_and_city(client, past, clock):
    headers, order = past()
    clock.now = ist(4)
    error(again(client, headers, order["id"]), 409, "restaurant_closed")
    clock.now = ist(20)
    client.patch("/api/profile", headers=headers, json={"city": "Pune"})
    error(again(client, headers, order["id"]), 409, "out_of_city")
    assert cart(client, headers) == EMPTY


def test_again_only_for_your_own_orders(client, past, login_as):
    _, order = past()
    stranger = login_as()
    error(again(client, stranger, order["id"]), 404, "not_found")
    error(again(client, stranger, uuid.uuid4()), 404, "not_found")
    assert again(client, {}, order["id"]).status_code == 401
    assert cart(client, stranger) == EMPTY


@pytest.mark.parametrize(
    ("arguments", "words"),
    [
        ({}, "restaurants"),
        ({"cuisine": "Chinese", "veg": True}, "Chinese, vegetarian"),
        (
            {"dish": "dosa", "max_price": 300, "min_spice": 3, "max_eta": 30},
            "dosa, up to ₹300, spicy, within 30 min",
        ),
        ({"min_spice": 1, "min_rating": 4.5}, "restaurants, a little spicy, rated 4.5"),
    ],
)
def test_the_trace_says_what_was_searched(arguments, words):
    text = describe("search_restaurants", arguments, {"total": 6}, None)
    assert text.startswith(f"Searched for {words}")
    assert text.endswith(": 6 found")


def test_the_trace_names_the_dish_added():
    items = [{"dish_id": d["id"], "name": d["name"]} for d in DISHES[:2]]
    result = {"items": items, "total": 686}
    arguments = {"dish_id": "D0001", "quantity": 2}
    assert describe("add_to_cart", arguments, result, None) == (
        f"Added 2 × {DISHES[0]['name']}. Cart total: ₹686"
    )
