"""Short, readable descriptions of what Genie did, for the chat's tool trace."""

_ERRORS = {
    "dish_blocked": "Skipped a dish that doesn't fit your profile",
    "restaurant_closed": "The restaurant is closed",
    "out_of_city": "The restaurant doesn't deliver to your city",
    "different_restaurant": "Your cart has dishes from another restaurant",
    "already_in_cart": "Some of this is already in your cart",
    "cart_empty": "Your cart is empty",
    "not_confirmed": "Waiting for your yes before ordering",
    "high_value_confirmation_required": "Needs a second yes",
    "confirmation_outdated": "The preview was out of date",
    "confirmation_expired": "The preview had expired",
    "cannot_cancel": "It's too late to cancel",
    "address_missing": "Your profile has no delivery address",
}


def _search(arguments: dict) -> str:
    """The search in words, like "dosa, up to ₹300, spicy"."""
    get = arguments.get
    words = [str(get(k))[:60] for k in ("dish", "restaurant", "cuisine") if get(k)]
    words = words or ["restaurants"]
    if get("veg"):
        words.append("vegetarian")
    if get("max_price"):
        words.append(f"up to ₹{get('max_price')}")
    if spice := get("min_spice"):
        words.append("spicy" if spice >= 3 else "a little spicy")
    if get("max_eta"):
        words.append(f"within {get('max_eta')} min")
    if get("min_rating"):
        words.append(f"rated {get('min_rating')} or more")
    return ", ".join(words)


def describe(name: str, arguments: dict, result: dict, error: str | None) -> str:
    if error:
        return _ERRORS.get(error, "That didn't work")
    match name:
        case "search_restaurants":
            return f"Searched for {_search(arguments)}: {result['total']} found"
        case "get_menu":
            return f"Read the menu of {result['restaurant']['name']}"
        case "add_to_cart":
            dish_id = arguments.get("dish_id")
            name = next(i["name"] for i in result["items"] if i["dish_id"] == dish_id)
            quantity = arguments.get("quantity") or 1
            return f"Added {quantity} × {name}. Cart total: ₹{result['total']}"
        case "update_cart_item":
            return f"Updated the cart: ₹{result['total']}"
        case "view_cart":
            return "Checked the cart"
        case "preview_order":
            return f"Prepared a preview: ₹{result['total']}"
        case "place_order":
            return "Placed the order"
        case "get_usual_order":
            restaurant = result["restaurant"]
            if restaurant is None:
                return "No usual order yet"
            return f"Found your usual from {restaurant['name']}"
        case "track_order":
            status = result["status"].replace("_", " ").lower()
            return f"Checked the order: {status}"
        case "cancel_order":
            return "Cancelled the order"
        case _:
            return "Used a tool"
