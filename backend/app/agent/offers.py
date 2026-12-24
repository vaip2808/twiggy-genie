"""Does Genie suggest food that no tool found? Decided by code, not by the model.

Told to offer only real dishes, the model still made some up, such as "a veg biryani"
where nobody sells biryani. It did so after an empty search, or without searching, so
those replies are checked before the user sees them. Only English spellings are
recognised.
"""

import re
from collections.abc import Iterable, Iterator

from google.genai import types

_SUGGESTS = re.compile(
    r"\?|\b(try|instead|suggest|recommend|how about)\b", re.IGNORECASE
)
# Too general to be a claim that something is sold.
_GENERAL = {"veg", "indian", "north", "south", "street", "food"}


def _words(text: str) -> set[str]:
    words = re.findall(r"\w+", text.split(" (")[0].lower())
    return {w[:-1] if len(w) > 3 and w.endswith("s") else w for w in words} - _GENERAL


def _sentences(text: str) -> list[str]:
    return re.findall(r"[^.!?\n]+[.!?]*\s*", text)


def _suggests(sentence: str) -> bool:
    return bool(_SUGGESTS.search(sentence))


def _dicts(value) -> Iterator[dict]:
    if isinstance(value, dict):
        yield value
        value = list(value.values())
    if isinstance(value, list):
        for item in value:
            yield from _dicts(item)


def found_words(history: Iterable[types.Content]) -> tuple[set[str], set[str]]:
    """Words in the dishes, and in the cuisines, that tools returned in this chat."""
    dishes, cuisines = set(), set()
    for content in history:
        for part in content.parts or []:
            if part.function_response is None:
                continue
            for item in _dicts(part.function_response.response):
                if "price" in item and item.get("allowed", True):
                    dishes |= _words(item["name"])
                if "cuisine" in item:
                    cuisines |= _words(item["cuisine"])
    return dishes, cuisines


def invented(
    reply: str,
    history: Iterable[types.Content],
    all_dishes: Iterable[str],
    all_cuisines: Iterable[str],
) -> set[str]:
    """Food words in the reply's suggestions that nothing in the chat backs up."""
    dish_words = set().union(*map(_words, all_dishes))
    cuisine_words = set().union(*map(_words, all_cuisines)) - dish_words
    dishes, cuisines = found_words(history)
    unknown = (dish_words - dishes) | (cuisine_words - cuisines)
    # Brackets hold sizes and prices, never the dish.
    said = [re.sub(r"\([^)]*\)", " ", s) for s in _sentences(reply) if _suggests(s)]
    return set().union(*map(_words, said)) & unknown


def rewrite_note(words: set[str], search: dict | None) -> str:
    if search is None:
        return (
            f"\n\nYour last draft suggested {', '.join(sorted(words))} without a search. "
            "Either search first, or write the reply again without naming any food."
        )
    return (
        f"\n\nYour last draft suggested {', '.join(sorted(words))}, which no search "
        f"found here. Write the whole reply again without that. {search['note']}"
    )


def plain_reply(reply: str, search: dict | None) -> str:
    """Used when the model can't manage it."""
    if search is None:
        kept = "".join(s for s in _sentences(reply) if not _suggests(s)).strip()
        return f"{kept} What would you like to eat?".strip()
    if search["unsafe_restaurants"]:
        why = "That's sold here, but it doesn't fit your diet or allergies."
    else:
        why = "I couldn't find that at any open restaurant in your city."
    names = [f"{a['name']} (₹{a['price']})" for a in search["alternatives"][:2]]
    if not names:
        return f"{why} What else would you like?"
    return f"{why} Would you like {' or '.join(names)} instead?"
