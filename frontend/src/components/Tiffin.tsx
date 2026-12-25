import tiffin from "../assets/tiffin.webp";
import { dishPhoto } from "../dishes";
import { rupees } from "../format";
import { whyBlocked } from "../ordering";
import type { Cart } from "../types";
import { Icon } from "./Icon";
import { RestaurantLogo } from "./RestaurantLogo";
import { Stepper } from "./Stepper";

/** What an empty tier suggests, and what it asks Genie for. */
const TIERS = [
  { name: "Main dish", request: "Add a main dish" },
  { name: "Side or bread", request: "Add a side or bread" },
  { name: "Drink or sweet", request: "Add a drink or something sweet" },
];

interface Props {
  cart: Cart | null;
  disabled: boolean;
  onQuantity: (dishId: string, quantity: number) => void;
  /** Puts a request in the message box, for the user to send. */
  onAsk: (request: string) => void;
  onReview: () => void;
}

/** The cart as a tiffin: each dish fills a tier. */
export function Tiffin({ cart, disabled, onQuantity, onAsk, onReview }: Props) {
  if (!cart) return null;
  const { items } = cart;
  const empty = items.length === 0;
  return (
    <section className="cart" aria-labelledby="cart-title">
      <header>
        <h2 id="cart-title">Your cart</h2>
        <span className="count">
          {items.length} {items.length === 1 ? "dish" : "dishes"}
        </span>
      </header>
      {empty && (
        <div className="cart-empty">
          <img src={tiffin} width={200} height={200} alt="" />
          <h3>Empty for now</h3>
          <p>Dishes stack up here when you or Genie add them.</p>
        </div>
      )}
      <div className="tiers">
        <h3>
          {cart.restaurant && <RestaurantLogo restaurant={cart.restaurant} />}
          {empty ? "Tiffin tiers" : `From ${cart.restaurant?.name}`}
        </h3>
        <ul>
          {items.map((item) => (
            <li key={item.dish_id} data-dish={item.dish_id} className="tier tier-full">
              {dishPhoto(item.name) && (
                <img src={dishPhoto(item.name)} width={480} height={480} alt="" />
              )}
              <span className="tier-name">{item.name}</span>
              <span className="tier-price">{rupees(item.line_total)}</span>
              <Stepper
                name={item.name}
                quantity={item.quantity}
                disabled={disabled}
                onQuantity={(quantity) => onQuantity(item.dish_id, quantity)}
              />
              {item.blocked_reasons.map((reason) => (
                <span key={reason} className="warning">
                  {whyBlocked([reason])}
                </span>
              ))}
            </li>
          ))}
          {TIERS.slice(items.length).map((tier) => (
            <li key={tier.name}>
              <button className="tier" onClick={() => onAsk(tier.request)}>
                Tier {TIERS.indexOf(tier) + 1} · {tier.name}
                <Icon name="add" size={22} />
              </button>
            </li>
          ))}
        </ul>
      </div>
      {!empty && (
        <p className="cart-total">
          <span>Total</span> <strong>{rupees(cart.total)}</strong>
        </p>
      )}
      {!empty && (
        <p className="hint">
          {cart.eta_minutes !== null && `About ${cart.eta_minutes} minutes to reach you. `}
          Review it here, or ask Genie to order.
        </p>
      )}
      {!empty && (
        <button className="button-primary" disabled={disabled} onClick={onReview}>
          Review order
        </button>
      )}
    </section>
  );
}
