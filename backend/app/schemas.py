import unicodedata
import uuid
from datetime import datetime
from typing import Annotated, Literal

from pydantic import (
    AfterValidator,
    BaseModel,
    BeforeValidator,
    ConfigDict,
    EmailStr,
    Field,
    StringConstraints,
    model_validator,
)

from app.domain import (
    CITY_ALIASES,
    CITY_CENTRES,
    MAX_QUANTITY,
    Diet,
    OrderStatus,
    VegType,
)


def _canonical_city(value: object) -> object:
    if isinstance(value, str):
        names = {c.lower(): c for c in CITY_CENTRES} | CITY_ALIASES
        return names.get(value.strip().lower(), value)
    return value


def _no_nul(value: str) -> str:
    if "\x00" in value:  # Postgres text can't store it
        raise ValueError("must not contain NUL characters")
    return value


def _one_line(value: str) -> str:
    if any(unicodedata.category(c) == "Cc" for c in value):
        raise ValueError("must not contain control characters")
    return value


Name = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=60),
    AfterValidator(_one_line),
]
City = Annotated[Literal[tuple(CITY_CENTRES)], BeforeValidator(_canonical_city)]
Address = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=500),
    AfterValidator(_no_nul),
]
AllergenInput = Annotated[
    list[Annotated[str, StringConstraints(max_length=50)]], Field(max_length=50)
]
Budget = Annotated[int, Field(gt=0, le=1_000_000)]
Lat = Annotated[float, Field(ge=-90, le=90)]
Lng = Annotated[float, Field(ge=-180, le=180)]


DishId = Annotated[str, StringConstraints(max_length=16, pattern=r"^[A-Za-z0-9]+$")]
Quantity = Annotated[int, Field(ge=1, le=MAX_QUANTITY)]


class _Input(BaseModel):
    model_config = ConfigDict(extra="forbid")


class _Coordinates(_Input):
    lat: Lat | None = None
    lng: Lng | None = None

    @model_validator(mode="after")
    def _both_or_neither(self):
        if (self.lat is None) != (self.lng is None):
            raise ValueError("lat and lng must be given together")
        return self


class SignupIn(_Coordinates):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    name: Name | None = None
    city: City
    diet: Diet  # required: guessing a diet would be unsafe
    address: Address | None = None
    allergens: AllergenInput = []
    budget: Budget | None = None


class LoginIn(_Input):
    email: EmailStr
    password: str = Field(max_length=128)


class ProfilePatch(_Coordinates):
    """Only the fields sent are changed. name, address and budget may be
    cleared with null."""

    name: Name | None = None
    address: Address | None = None
    city: City | None = None
    diet: Diet | None = None
    allergens: AllergenInput | None = None
    budget: Budget | None = None

    @model_validator(mode="after")
    def _required_fields_not_null(self):
        for name in ("city", "diet", "allergens", "lat", "lng"):
            if name in self.model_fields_set and getattr(self, name) is None:
                raise ValueError(f"{name} can't be null")
        return self


class EvalProfileIn(BaseModel):
    diet: Diet
    allergens: AllergenInput = []
    city: City
    budget: Budget | None = None


class TokenOut(BaseModel):
    token: str


class ProfileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    email: str | None
    name: str | None
    address: str | None
    city: str
    lat: float
    lng: float
    diet: Diet
    allergens: list[str]
    budget: int | None


# Restaurant output deliberately has no `description`: it is untrusted text.
class RestaurantOut(BaseModel):
    id: str
    name: str
    city: str
    cuisine: str
    rating: float
    price_band: int
    open_hours: str
    is_open_now: bool


class DishHit(BaseModel):
    id: str
    name: str
    veg_type: VegType
    spice_level: int
    allergens: list[str]
    price: int
    rating: float
    eta_minutes: int


class RestaurantHit(RestaurantOut):
    distance_km: float
    eta_minutes: int = Field(description="ETA of the fastest matching dish")
    matching_dishes: int = Field(description="Dishes that match and are safe for you")
    lowest_price: int = Field(description="Cheapest matching dish, in rupees")
    top_dishes: list[DishHit] = Field(description="Up to 3 best-rated matching dishes")


class Alternative(BaseModel):
    dish_id: str
    name: str
    price: int
    restaurant_id: str
    restaurant_name: str


class SearchOut(BaseModel):
    total: int
    unsafe_restaurants: int = Field(
        description="Restaurants that also match, but are left out because every "
        "matching dish breaks the user's diet or allergies"
    )
    alternatives: list[Alternative] = Field(
        description="Only when nothing matched: up to 3 similar dishes that are safe "
        "for the user and can be ordered now"
    )
    limit: int
    offset: int
    restaurants: list[RestaurantHit]
    note: str | None = Field(
        description="Only when nothing matched: why, and which dishes may be suggested"
    )


class MenuDish(BaseModel):
    id: str
    name: str
    veg_type: VegType
    jain_friendly: bool
    spice_level: int
    allergens: list[str]
    price: int
    prep_minutes: int
    rating: float
    eta_minutes: int | None = Field(description="Null outside your city")
    allowed: bool
    blocked_reasons: list[str]


class MenuOut(BaseModel):
    restaurant: RestaurantOut
    deliverable: bool = Field(description="The restaurant is in your city")
    dishes: list[MenuDish]


class CartItemIn(_Input):
    dish_id: DishId
    quantity: Quantity = 1


class QuantityIn(_Input):
    quantity: Quantity


class LineItem(BaseModel):
    dish_id: str
    name: str
    price: int
    quantity: int
    line_total: int


class CartLine(LineItem):
    blocked_reasons: list[str] = Field(
        description="Not empty if a profile change made this dish unsafe for you"
    )


class CartOut(BaseModel):
    restaurant: RestaurantOut | None
    items: list[CartLine]
    total: int
    eta_minutes: int | None = Field(description="Null if empty or outside your city")


class PreviewOut(BaseModel):
    confirmation_id: str
    expires_at: datetime
    restaurant: RestaurantOut
    items: list[LineItem]
    total: int
    address: str
    eta_minutes: int
    over_budget: bool
    needs_second_confirmation: bool
    warnings: list[str]
    next_step: str = Field(description="What an assistant must do before ordering")


class PlaceOrderIn(_Input):
    confirmation_id: str = Field(max_length=64, pattern=r"^[A-Za-z0-9_-]+$")
    confirm_high_value: bool = Field(
        default=False,
        description="Only counts after the server has asked for a second confirmation",
    )


class OrderAgainIn(_Input):
    replace_cart: bool = Field(
        default=False, description="Empty the cart first, if it has dishes in it"
    )


class OrderEventOut(BaseModel):
    status: OrderStatus
    at: datetime


class OrderOut(BaseModel):
    id: uuid.UUID
    status: OrderStatus
    restaurant_id: str
    restaurant_name: str
    cuisine: str
    items: list[LineItem]
    total: int
    address: str
    eta_minutes: int = Field(description="Delivery estimate when ordered")
    placed_at: datetime
    estimated_delivery_at: datetime | None = Field(
        description="On the simulator's clock. Null if cancelled"
    )
    can_cancel: bool
    events: list[OrderEventOut]


class OrdersOut(BaseModel):
    total: int
    limit: int
    offset: int
    orders: list[OrderOut]


class UsualOut(BaseModel):
    """At today's prices, and checked against today's profile."""

    restaurant: RestaurantOut | None = Field(
        description="Null if the user has no usual order yet"
    )
    times_ordered: int = Field(description="Orders from this restaurant")
    items: list[CartLine]
    total: int
    can_order_now: bool = Field(
        description="False if the restaurant is closed or a dish is blocked"
    )


class ChatIn(_Input):
    """Either a message, or `confirm` when the user presses the Confirm button."""

    message: (
        Annotated[
            str,
            StringConstraints(strip_whitespace=True, min_length=1, max_length=1000),
            AfterValidator(_no_nul),
        ]
        | None
    ) = None
    confirm: str | None = Field(
        default=None, max_length=64, description="The confirmation_id being confirmed"
    )

    @model_validator(mode="after")
    def _exactly_one(self):
        if (self.message is None) == (self.confirm is None):
            raise ValueError("send either message or confirm")
        return self


class ChatMessageOut(BaseModel):
    role: Literal["user", "genie"]
    text: str
    tools: list[str] = Field(description="Tools Genie used before this reply")
    restaurants: list[RestaurantHit] = Field(
        default=[], description="Shown as cards with this reply"
    )


class ChatOut(BaseModel):
    messages: list[ChatMessageOut]
    waiting_for: str | None = Field(
        description="The confirmation_id waiting for the user's yes"
    )
    preview: PreviewOut | None = Field(
        description="That preview, if it can still be ordered"
    )
    answering: bool = Field(description="Genie is still writing a reply")
    asked_again: bool = Field(description="The user said yes once and needs a second")
