import { useLayoutEffect, useRef, useState } from "react";

import { dishPhoto, type Featured, featured } from "../dishes";
import { flyToTiffin } from "../flight";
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
        {featured(restaurants).map((place) => (
          <RestaurantCard key={place.restaurant.id} place={place} {...rest} />
        ))}
      </ul>
      <p className="hint">Photos show the kind of dish, not the exact plate you’ll get.</p>
    </section>
  );
}

interface CardProps extends Omit<Props, "restaurants"> {
  place: Featured;
}

function RestaurantCard({ place, cart, disabled, actions }: CardProps) {
  const { restaurant, dishes, photo } = place;
  const [adding, setAdding] = useState(false);
  const [switchFor, setSwitchFor] = useState<DishHit | null>(null);
  const other = cart?.restaurant && cart.restaurant.id !== restaurant.id && cart.restaurant;
  const locked = disabled || adding;

  const photos = useRef(new Map<string, HTMLImageElement | null>());
  const added = useRef<string | null>(null); // takes off once the server has accepted it
  useLayoutEffect(() => {
    const dishId = added.current;
    if (!dishId || !cart?.items.some((item) => item.dish_id === dishId)) return;
    added.current = null;
    const plate = photos.current.get(dishId);
    if (plate) flyToTiffin(plate, dishId);
  }, [cart]);

  function add(dishId: string, work: (dishId: string) => Promise<void>) {
    added.current = dishId;
    void change(() => work(dishId));
  }

  async function change(work: () => Promise<void>) {
    setAdding(true);
    await work();
    setAdding(false);
    setSwitchFor(null);
  }

  return (
    <li className="place">
      <header>
        <h3>{restaurant.name}</h3>
        <p>{restaurant.cuisine}</p>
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
        {dishes.map((dish, i) => {
          const inCart = cart?.items.find((item) => item.dish_id === dish.id);
          return (
            <li key={dish.id} className={i === 0 ? "featured" : undefined}>
              <img
                ref={(image) => void photos.current.set(dish.id, image)}
                src={i === 0 ? photo : dishPhoto(dish.name)}
                width={480}
                height={480}
                loading="lazy"
                alt=""
              />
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
                    other ? setSwitchFor(dish) : add(dish.id, actions.add)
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
            onClick={() => add(switchFor.id, actions.replaceCart)}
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
