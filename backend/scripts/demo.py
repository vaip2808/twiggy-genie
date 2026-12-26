"""Two shared logins for trying the app. Their passwords are public, in the README."""

from argon2 import PasswordHasher
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.domain import CITY_CENTRES
from app.models import User

DEMO_USERS = (
    {
        "email": "demo-veg@example.com",
        "password": "twiggy-demo-veg",
        "name": "Demo Veg",
        "city": "Bengaluru",
        "diet": "veg",
        "allergens": ["peanut"],
        "budget": 500,
    },
    {
        "email": "demo-nonveg@example.com",
        "password": "twiggy-demo-nonveg",
        "name": "Demo Nonveg",
        "city": "Mumbai",
        "diet": "nonveg",
        "allergens": [],
        "budget": None,
    },
)


def add_demo_users(session: Session) -> None:
    """Create them, or undo changes that visitors made to their profiles."""
    for demo in DEMO_USERS:
        user = session.scalar(select(User).where(User.email == demo["email"]))
        if user is None:
            user = User(email=demo["email"])
            session.add(user)
        user.password_hash = PasswordHasher().hash(demo["password"])
        user.address = f"{demo['city']} city centre"
        user.lat, user.lng = CITY_CENTRES[demo["city"]]
        for field in ("name", "city", "diet", "allergens", "budget"):
            setattr(user, field, demo[field])
        session.flush()
