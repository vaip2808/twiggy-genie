import { listed, rupees, timeOf } from "../format";
import type { Order, OrderStatus } from "../types";
import { type Stage, StagePicture } from "./Pictures";

export const STATUS_TEXT: Record<OrderStatus, string> = {
  PLACED: "Placed",
  ACCEPTED: "Accepted",
  PREPARING: "Being cooked",
  OUT_FOR_DELIVERY: "On its way",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};
const STAGES: Stage[] = [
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

/** Followed live: the server pushes every new status. */
export function OrderCard({ order, onCancel }: { order: Order; onCancel: () => void }) {
  const reached = STAGES.findIndex((stage) => stage === order.status);
  const moving = reached >= 0 && order.status !== "DELIVERED";
  return (
    <section className="order" aria-labelledby="order-title">
      <h2 id="order-title">Your order from {order.restaurant_name}</h2>
      <p role="status" className="order-status">
        {STATUS_TEXT[order.status]}
      </p>
      {moving && order.estimated_delivery_at && (
        <p className="order-arrival">
          Arrives around <strong>{timeOf(order.estimated_delivery_at)}</strong>
        </p>
      )}
      {reached >= 0 && (
        <ol aria-label="Order progress">
          {STAGES.map((stage, i) => (
            <li
              key={stage}
              className={i <= reached ? "reached" : undefined}
              aria-current={i === reached ? "step" : undefined}
            >
              <StagePicture stage={stage} />
              {STATUS_TEXT[stage]}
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
