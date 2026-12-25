"""Which restaurants the chat shows as cards under a reply. The model doesn't choose them."""

MAX_CARDS = 8

# After these, the cart, preview or order on screen says more than a list of places.
_DONE_BROWSING = {
    "add_to_cart",
    "update_cart_item",
    "preview_order",
    "place_order",
    "get_usual_order",
    "track_order",
    "cancel_order",
}


def update(cards: list[dict], tool: str, result: dict) -> list[dict]:
    """The cards to show once this tool has succeeded."""
    if tool == "search_restaurants":
        return result["restaurants"][:MAX_CARDS]
    return [] if tool in _DONE_BROWSING else cards
