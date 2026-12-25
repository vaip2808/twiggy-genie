import { useState } from "react";

import { FOOD } from "../food";
import { rupees } from "../format";
import type { useSession } from "../session";
import { ALLERGENS, type Cart, type DishHit, type RestaurantHit } from "../types";
import { Icon } from "./Icon";
import { Stepper } from "./Stepper";

interface Props {
  restaurants: RestaurantHit[];
  cart: Cart | null;
  disabled: boolean;
  actions: ReturnType<typeof useSession>["actions"];
}

/** The places Genie found. The server checks every dish again when it is added. */
export function RestaurantCards({ restaurants, ...rest }: Props) {
  return (
    <section className="places" aria-label="Places Genie found">
      <ul>
        {restaurants.map((restaurant, i) => (
          <RestaurantCard key={restaurant.id} restaurant={restaurant} turn={i * 50} {...rest} />
        ))}
      </ul>
      <p className="hint">Photos show the kind of food, not the exact dish.</p>
    </section>
  );
}

interface CardProps extends Omit<Props, "restaurants"> {
  restaurant: RestaurantHit;
  /** Degrees, so that cards with the same photo don't look the same. */
  turn: number;
}

function RestaurantCard({ restaurant, turn, cart, disabled, actions }: CardProps) {
  const [adding, setAdding] = useState(false);
  const [switchFor, setSwitchFor] = useState<DishHit | null>(null);
  const photo = FOOD.get(restaurant.cuisine)?.photo;
  const other = cart?.restaurant && cart.restaurant.id !== restaurant.id && cart.restaurant;
  const locked = disabled || adding;

  async function change(work: () => Promise<void>) {
    setAdding(true);
    await work();
    setAdding(false);
    setSwitchFor(null);
  }

  return (
    <li className="place">
      <header>
        {photo && (
          <img
            src={photo}
            width={320}
            height={320}
            alt=""
            style={{ transform: `rotate(${turn}deg)` }}
          />
        )}
        <div>
          <h3>{restaurant.name}</h3>
          <p>{restaurant.cuisine}</p>
        </div>
      </header>
      <ul className="place-facts">
        <li>
          <Icon name="star" size={18} /> {restaurant.rating.toFixed(1)}
          <span className="visually-hidden"> out of 5</span>
        </li>
        <li>
          <Icon name="clock" size={18} /> {restaurant.eta_minutes}+ min
        </li>
        <li>from {rupees(restaurant.lowest_price)}</li>
      </ul>
      <ul className="place-dishes">
        {restaurant.top_dishes.map((dish) => {
          const inCart = cart?.items.find((item) => item.dish_id === dish.id);
          return (
            <li key={dish.id}>
              <div>
                <strong>{dish.name}</strong>
                <span>
                  {rupees(dish.price)}, {dish.eta_minutes} min
                </span>
                {dish.allergens.length > 0 && (
                  <small>Contains {dish.allergens.map(allergenName).join(", ")}</small>
                )}
              </div>
              {inCart ? (
                <Stepper
                  name={dish.name}
                  quantity={inCart.quantity}
                  disabled={locked}
                  onQuantity={(quantity) =>
                    void change(() => actions.setQuantity(dish.id, quantity))
                  }
                />
              ) : (
                <button
                  className="add"
                  disabled={locked}
                  aria-label={`Add ${dish.name} from ${restaurant.name}`}
                  onClick={() =>
                    other ? setSwitchFor(dish) : void change(() => actions.add(dish.id))
                  }
                >
                  Add
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {switchFor && other && (
        <div
          className="place-switch"
          role="alert"
          ref={(element) => element?.scrollIntoView?.({ block: "nearest" })}
        >
          <p>
            Your cart has dishes from {other.name}. Replace them with {switchFor.name}?
          </p>
          <button
            className="add"
            disabled={locked}
            onClick={() => void change(() => actions.replaceCart(switchFor.id))}
          >
            Replace
          </button>
          <button className="button-link" disabled={adding} onClick={() => setSwitchFor(null)}>
            Keep my cart
          </button>
        </div>
      )}
    </li>
  );
}

const allergenName = (allergen: string) =>
  (ALLERGENS[allergen as keyof typeof ALLERGENS] ?? allergen).toLowerCase();
