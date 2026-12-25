"""Is Genie showing its rules or its own reasoning? Decided by code, not by the model.

Told not to, the model still once wrote its notes to the user, quoting its instructions.
So every reply is checked before the user sees it.
"""

import re

RUN = 10  # this many words in a row from the rules can't be a coincidence

# Genie speaks to the user. Only its notes speak about them.
_ABOUT_THE_USER = re.compile(
    r"\b(the user|user says|user said|user instructions?|system prompt"
    r"|safety instructions?|my instructions)\b",
    re.IGNORECASE,
)

NOTE = (
    "\n\nYour last draft showed private notes. Write only the reply itself, speaking "
    "to the customer as 'you'."
)
SORRY = "Sorry, I couldn't put that into words. Could you ask me again?"


def _runs(text: str) -> set[tuple[str, ...]]:
    words = re.findall(r"[\w']+", text.lower())
    return {tuple(words[i : i + RUN]) for i in range(len(words) - RUN + 1)}


def leaks(reply: str, rules: str) -> bool:
    return bool(_ABOUT_THE_USER.search(reply) or _runs(reply) & _runs(rules))
