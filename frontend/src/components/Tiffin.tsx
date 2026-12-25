import tiffin from "../assets/tiffin.webp";
import { rupees } from "../format";
import type { Cart } from "../types";
import { Icon } from "./Icon";
import { CuisinePicture } from "./Pictures";

const MAX_QUANTITY = 50;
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
}

/** The cart as a tiffin: each dish fills a tier. */
export function Tiffin({ cart, disabled, onQuantity, onAsk }: Props) {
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
          <p>Dishes stack up here when Genie adds them.</p>
        </div>
      )}
      <div className="tiers">
        <h3>
          <CuisinePicture cuisine={cart.restaurant?.cuisine} />
          {empty ? "Tiffin tiers" : `From ${cart.restaurant?.name}`}
        </h3>
        <ul>
          {items.map((item) => (
            <li key={item.dish_id} className="tier tier-full">
              <span className="tier-name">{item.name}</span>
              <span className="tier-price">{rupees(item.line_total)}</span>
              <span
                className="stepper"
                role="group"
                aria-label={`Quantity of ${item.name}`}
              >
                <button
                  disabled={disabled}
                  aria-label={item.quantity === 1 ? `Remove ${item.name}` : "One less"}
                  onClick={() => onQuantity(item.dish_id, item.quantity - 1)}
                >
                  −
                </button>
                <output>
                  <span key={item.quantity}>{item.quantity}</span>
                </output>
                <button
                  disabled={disabled || item.quantity >= MAX_QUANTITY}
                  aria-label="One more"
                  onClick={() => onQuantity(item.dish_id, item.quantity + 1)}
                >
                  +
                </button>
              </span>
              {item.blocked_reasons.map((reason) => (
                <span key={reason} className="warning">
                  {reason}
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
          Ask Genie to order when it looks right.
        </p>
      )}
    </section>
  );
}
