import { listed, rupees, timeOf } from "../format";
import { UPDATE_TEXT } from "../session";
import type { Order, OrderStatus } from "../types";
import { Scooter } from "./Pictures";

export const STATUS_TEXT: Record<OrderStatus, string> = {
  PLACED: "Placed",
  ACCEPTED: "Accepted",
  PREPARING: "Being cooked",
  OUT_FOR_DELIVERY: "On its way",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};
const STAGES: OrderStatus[] = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];

/** When each step happened. Steps still to come have no time. */
export function OrderSteps({ order }: { order: Order }) {
  const cancelled = order.status === "CANCELLED";
  const stages = cancelled ? order.events.map((e) => e.status) : STAGES;
  return (
    <ol className="order-steps" aria-label="Order steps">
      {stages.map((stage) => {
        const event = order.events.find((e) => e.status === stage);
        return (
          <li
            key={stage}
            className={event ? "reached" : undefined}
            aria-current={stage === order.status ? "step" : undefined}
          >
            {STATUS_TEXT[stage]}
            {event && <time dateTime={event.at}>{timeOf(event.at)}</time>}
          </li>
        );
      })}
    </ol>
  );
}

/** The order in the chat. The server pushes every change to it. */
export function LiveOrder({ order }: { order: Order }) {
  const moving = order.status !== "DELIVERED" && order.status !== "CANCELLED";
  return (
    <section className="live-order" aria-label={`Order from ${order.restaurant_name}`}>
      <p className="live-order-news">{UPDATE_TEXT[order.status](order)}</p>
      {moving && order.estimated_delivery_at && (
        <p>
          Arrives around <strong>{timeOf(order.estimated_delivery_at)}</strong>
        </p>
      )}
      <OrderSteps order={order} />
    </section>
  );
}

export function OrderCard({ order, onCancel }: { order: Order; onCancel: () => void }) {
  const reached = STAGES.indexOf(order.status);
  return (
    <section className="order" aria-labelledby="order-title">
      <h2 id="order-title">Your order from {order.restaurant_name}</h2>
      <p role="status" className="order-status">
        {STATUS_TEXT[order.status]}
      </p>
      {reached >= 0 && (
        <div className="road" data-status={order.status}>
          {/* Above the middle of the stage the order has reached */}
          <span style={{ left: `${((reached + 0.5) / STAGES.length) * 100}%` }}>
            <Scooter />
          </span>
        </div>
      )}
      {reached >= 0 && (
        <ol aria-label="Order progress">
          {STAGES.map((stage, i) => (
            <li
              key={stage}
              className={i <= reached ? "reached" : undefined}
              aria-current={i === reached ? "step" : undefined}
            >
              <span className="visually-hidden">{STATUS_TEXT[stage]}</span>
            </li>
          ))}
        </ol>
      )}
      <p>
        {listed(order.items)}, {rupees(order.total)}
      </p>
      {order.can_cancel && (
        <button className="button-link" onClick={onCancel}>
          Cancel order
        </button>
      )}
    </section>
  );
}
