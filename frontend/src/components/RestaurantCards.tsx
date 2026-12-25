import { dishPhoto, type Featured, featured } from "../dishes";
import { rupees } from "../format";
import { type Actions, contains, useOrdering } from "../ordering";
import type { Cart, RestaurantHit } from "../types";
import { Icon } from "./Icon";
import { RestaurantLogo } from "./RestaurantLogo";

interface Props {
  restaurants: RestaurantHit[];
  cart: Cart | null;
  disabled: boolean;
  actions: Actions;
}

/** The places Genie found. */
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
  place: Featured<RestaurantHit>;
}

function RestaurantCard({ place, ...rest }: CardProps) {
  const { restaurant, dishes, photo } = place;
  const { photoOf, button, question } = useOrdering({ restaurant, ...rest });
  return (
    <li className="place">
      <header>
        <RestaurantLogo restaurant={restaurant} />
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
        {dishes.map((dish, i) => (
          <li key={dish.id} className={i === 0 ? "featured" : undefined}>
            <img
              ref={photoOf(dish.id)}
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
              {dish.allergens.length > 0 && <small>{contains(dish.allergens)}</small>}
            </div>
            {button(dish)}
          </li>
        ))}
      </ul>
      {question}
    </li>
  );
}
