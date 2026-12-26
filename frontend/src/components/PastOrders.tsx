import { useCallback, useEffect, useState } from "react";

import { type Api, ApiError } from "../api";
import { dayOf, listed, rupees, timeOf } from "../format";
import { type Actions, whyBlocked } from "../ordering";
import type { Cart, Order } from "../types";
import { OrderSteps, STATUS_TEXT } from "./OrderCard";
import { RestaurantLogo } from "./RestaurantLogo";

interface Props {
  api: Api;
  cart: Cart | null;
  order: Order | null;
  disabled: boolean;
  actions: Actions;
  onViewCart: () => void;
  onBrowse: () => void;
  onProblem: (problem: unknown) => void;
}

export function PastOrders({ api, order: followed, onBrowse, onProblem, ...rest }: Props) {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [total, setTotal] = useState(0);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  const read = useCallback(
    async (shown: Order[]) => {
      setBusy(true);
      setFailed(false);
      try {
        const page = await api.orders(shown.length);
        // An order placed meanwhile moves the pages by one.
        const added = page.orders.filter((o) => !shown.some((s) => s.id === o.id));
        setOrders([...shown, ...added]);
        setTotal(page.total);
      } catch (problem) {
        if (problem instanceof ApiError && problem.status !== 401) setFailed(true);
        else onProblem(problem);
      } finally {
        setBusy(false);
      }
    },
    [api],
  );

  // Again when a new order is placed.
  useEffect(() => void read([]), [read, followed?.id]);

  const changed = (order: Order) =>
    setOrders((now) => now && now.map((o) => (o.id === order.id ? order : o)));

  return (
    <section aria-label="Your orders">
      {!orders && !failed && <p className="thinking">Finding your orders</p>}
      {orders?.length === 0 && (
        <div className="orders-empty">
          <h3>No orders yet</h3>
          <p>Once you order, you can follow it and order it again from here.</p>
          <button className="button-primary" onClick={onBrowse}>
            Browse restaurants
          </button>
        </div>
      )}
      <ul className="orders">
        {orders?.map((order) => (
          <PastOrder
            key={order.id}
            api={api}
            order={order.id === followed?.id ? followed : order}
            onChanged={changed}
            isFollowed={order.id === followed?.id}
            onProblem={onProblem}
            {...rest}
          />
        ))}
      </ul>
      {failed && (
        <p className="notice" role="alert">
          Your orders couldn’t be read.{" "}
          <button className="button-link" onClick={() => read(orders ?? [])}>
            Try again
          </button>
        </p>
      )}
      {!failed && orders && orders.length < total && (
        <button className="orders-more" disabled={busy} onClick={() => read(orders)}>
          Show more
        </button>
      )}
    </section>
  );
}

interface OrderProps extends Pick<
  Props,
  "api" | "cart" | "disabled" | "actions" | "onViewCart" | "onProblem"
> {
  order: Order;
  isFollowed: boolean;
  onChanged: (order: Order) => void;
}

function PastOrder({ api, order, isFollowed, onChanged, onProblem, ...rest }: OrderProps) {
  const { cart, disabled, actions, onViewCart } = rest;
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState("");
  const [filled, setFilled] = useState<number | null>(null); // the new total
  const locked = disabled || busy;
  const details = `order-${order.id}`;

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setAsking(false);
    setProblem("");
    setFilled(null);
    try {
      await work();
    } catch (error) {
      if (!(error instanceof ApiError) || error.status === 401) onProblem(error);
      else if (error.code === "cart_not_empty") setAsking(true);
      else setProblem(explain(error, order));
    } finally {
      setBusy(false);
    }
  }

  const again = (replace: boolean) =>
    run(async () => {
      const next = await api.orderAgain(order.id, replace);
      actions.cartFilled(next);
      setFilled(next.total);
    });

  const cancel = () =>
    run(async () => {
      const cancelled = await api.cancelOrder(order.id);
      onChanged(cancelled);
      if (isFollowed) actions.orderChanged(cancelled);
    });

  return (
    <li className="past-order">
      <header>
        <RestaurantLogo
          restaurant={{
            id: order.restaurant_id,
            name: order.restaurant_name,
            cuisine: order.cuisine,
          }}
        />
        <div>
          <h3>{order.restaurant_name}</h3>
          <p>
            {dayOf(order.placed_at)}, {timeOf(order.placed_at)}
          </p>
        </div>
        <span className={`order-pill order-pill-${order.status.toLowerCase()}`}>
          {STATUS_TEXT[order.status]}
        </span>
      </header>
      {!open && (
        <p className="past-order-food">
          {listed(order.items)}
          <strong>{rupees(order.total)}</strong>
        </p>
      )}
      {open && (
        <div id={details} className="past-order-details">
          <table>
            <tbody>
              {order.items.map((item) => (
                <tr key={item.dish_id}>
                  <td>{item.quantity} ×</td>
                  <td>{item.name}</td>
                  <td>{rupees(item.line_total)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td />
                <th scope="row">Total</th>
                <td>{rupees(order.total)}</td>
              </tr>
            </tfoot>
          </table>
          <p>
            Address: <strong>{order.address}</strong>
          </p>
          <OrderSteps order={order} />
        </div>
      )}
      <footer>
        <button
          className="add"
          disabled={locked}
          aria-label={`Order again from ${order.restaurant_name}`}
          onClick={() => again(false)}
        >
          Order again
        </button>
        <button
          className="button-link"
          aria-expanded={open}
          aria-controls={open ? details : undefined}
          onClick={() => setOpen(!open)}
        >
          {open ? "Hide details" : "See details"}
        </button>
        {order.can_cancel && (
          <button className="button-link" disabled={locked} onClick={cancel}>
            Cancel order
          </button>
        )}
      </footer>
      {asking && (
        <div className="place-switch" role="alert">
          <p>
            Your cart has dishes from {cart?.restaurant?.name ?? "another order"}. Replace
            them with this order?
          </p>
          <button className="add" disabled={locked} onClick={() => again(true)}>
            Replace
          </button>
          <button className="button-link" onClick={() => setAsking(false)}>
            Keep my cart
          </button>
        </div>
      )}
      {problem && (
        <p className="notice" role="alert">
          {problem}
        </p>
      )}
      {filled !== null && (
        <p className="past-order-filled" role="status">
          In your cart
          {filled === order.total
            ? ` for ${rupees(filled)}.`
            : `. Today it costs ${rupees(filled)}, then it was ${rupees(order.total)}.`}{" "}
          <button className="button-link view-cart" onClick={onViewCart}>
            View cart
          </button>
        </p>
      )}
    </li>
  );
}

function explain(error: ApiError, order: Order): string {
  const { dish_id, reasons } = error.details;
  const dish = order.items.find((item) => item.dish_id === dish_id);
  if (error.code !== "dish_blocked" || !dish || !reasons) return error.message;
  return `${dish.name} no longer fits your profile, so nothing was added. ${whyBlocked(reasons)}.`;
}
