import { useEffect, useRef, useState } from "react";

import { type Api, ApiError } from "../api";
import { dishPhoto } from "../dishes";
import { rupees } from "../format";
import { type Actions, byKind, contains, useOrdering, whyBlocked } from "../ordering";
import type { Cart, MenuDish, Place } from "../types";
import { Icon } from "./Icon";
import { RestaurantLogo } from "./RestaurantLogo";

interface Props {
  api: Api;
  restaurant: Place;
  cart: Cart | null;
  disabled: boolean;
  actions: Actions;
  onBack: () => void;
}

/** A whole menu. "Masala Dosa (Large)" and "Masala Dosa" are one kind, with one photo. */
export function Menu({ api, restaurant, onBack, ...rest }: Props) {
  const [dishes, setDishes] = useState<MenuDish[] | null>(null);
  const [error, setError] = useState("");
  const { photoOf, button, question } = useOrdering({ restaurant, ...rest });

  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  useEffect(() => {
    api.menu(restaurant.id).then(
      (menu) => setDishes(menu.dishes),
      (problem) => {
        if (!(problem instanceof ApiError)) throw problem;
        setError(problem.message);
      },
    );
  }, [api, restaurant.id]);

  const kinds = byKind((dishes ?? []).filter((dish) => dish.allowed));
  const blocked = byKind((dishes ?? []).filter((dish) => !dish.allowed));

  return (
    <article className="menu">
      <button className="button-link menu-back" onClick={onBack}>
        <Icon name="arrow" size={20} /> All restaurants
      </button>
      <header>
        <RestaurantLogo restaurant={restaurant} />
        <div>
          <h2 ref={heading} tabIndex={-1}>
            {restaurant.name}
          </h2>
          <p>
            {restaurant.cuisine}, rated {restaurant.rating.toFixed(1)}, open{" "}
            {restaurant.open_hours.replace("-", " to ")}
          </p>
        </div>
      </header>
      {!restaurant.is_open_now && (
        <p className="notice">This restaurant is closed now, so you can’t order from it.</p>
      )}
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}
      {!dishes && !error && <p className="thinking">Reading the menu</p>}
      {question}
      {kinds.map(([kind, variants]) => (
        <section key={kind} className="menu-kind" aria-label={kind}>
          <img
            ref={photoOf(...variants.map((dish) => dish.id))}
            src={dishPhoto(kind)}
            width={480}
            height={480}
            loading="lazy"
            alt=""
          />
          <div>
            <h3>{kind}</h3>
            <ul>
              {variants.map((dish) => (
                <li key={dish.id}>
                  <span
                    className={`food-mark food-mark-${dish.veg_type === "egg" ? "eggetarian" : dish.veg_type}`}
                    aria-hidden="true"
                  />
                  <div>
                    <strong>{dish.name}</strong>
                    <span>
                      {rupees(dish.price)}, {dish.eta_minutes} min
                      {dish.spice_level >= 4 && ", very spicy"}
                    </span>
                    {dish.allergens.length > 0 && <small>{contains(dish.allergens)}</small>}
                  </div>
                  {restaurant.is_open_now && button(dish)}
                </li>
              ))}
            </ul>
          </div>
        </section>
      ))}
      {blocked.length > 0 && (
        <section className="menu-blocked" aria-labelledby="not-for-you">
          <h3 id="not-for-you">Not for you</h3>
          <p>These don’t fit your profile, so they can’t be added.</p>
          <ul>
            {blocked.map(([kind, [dish]]) => (
              <li key={kind}>
                <img src={dishPhoto(kind)} width={480} height={480} loading="lazy" alt="" />
                <div>
                  <strong>{kind}</strong>
                  <small>{whyBlocked(dish!.blocked_reasons)}</small>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {dishes && (
        <p className="hint">
          Photos show the kind of dish, not the exact plate you’ll get.
        </p>
      )}
    </article>
  );
}
