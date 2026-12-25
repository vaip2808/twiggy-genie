import { useCallback, useEffect, useRef, useState } from "react";

import type { Api } from "../api";
import { rupees } from "../format";
import { type State, useSession } from "../session";
import { Chat } from "./Chat";
import { Icon, Logo } from "./Icon";
import { OrderCard, STATUS_TEXT } from "./OrderCard";
import { ClosingTiffin } from "./Pictures";
import { ProfileDialog } from "./ProfileDialog";
import { Tiffin } from "./Tiffin";

const GENIE_STATUS = { ready: "Genie ready", busy: "Thinking", offline: "Offline" };

interface Props {
  api: Api;
  onSignedOut: (message?: string) => void;
}

export function Home({ api, onSignedOut }: Props) {
  const expired = useCallback(
    () => onSignedOut("Your session has ended. Log in again."),
    [onSignedOut],
  );
  const { state, actions } = useSession(api, expired);
  const [showProfile, setShowProfile] = useState(false);
  const [showCart, setShowCart] = useState(false); // only matters on small screens

  // A new object every time, so the same request can be asked for twice.
  const [ask, setAsk] = useState<{ text: string } | null>(null);
  const online = useOnline();
  const justPlaced = useJustPlaced(state);

  const { cart, order } = state;
  const failed = !state.loaded && state.entries.length > 0;
  const status = !online || failed ? "offline" : state.busy ? "busy" : "ready";
  const count = cart?.items.reduce((sum, item) => sum + item.quantity, 0) ?? 0;
  const summary = count
    ? `Cart: ${count} ${count === 1 ? "item" : "items"}, ${rupees(cart!.total)}`
    : order
      ? `Order: ${STATUS_TEXT[order.status]}`
      : "Cart is empty";

  return (
    <div className="home">
      <header className="top">
        <h1 className="brand">
          <Logo />
        </h1>
        <p className={`genie-status genie-${status}`}>{GENIE_STATUS[status]}</p>
        <nav>
          {state.entries.length > 0 && (
            <button onClick={actions.clearChat} disabled={state.busy}>
              New chat
            </button>
          )}
          <button onClick={() => setShowProfile(true)}>
            <Icon name="person" size={22} /> Profile
          </button>
        </nav>
      </header>
      <button
        className="cart-toggle"
        aria-expanded={showCart}
        aria-controls="cart"
        onClick={() => setShowCart(!showCart)}
      >
        <span>{summary}</span>
        <span>{showCart ? "Back to chat" : "View"}</span>
      </button>
      <div className={showCart ? "columns columns-cart" : "columns"}>
        <Chat state={state} actions={actions} ask={ask} />
        <aside id="cart" aria-label="Cart and order">
          {order && (
            <OrderCard order={order} onCancel={() => actions.cancelOrder(order.id)} />
          )}
          <Tiffin
            cart={cart}
            disabled={state.busy}
            onQuantity={actions.setQuantity}
            onAsk={(text) => {
              setAsk({ text });
              setShowCart(false);
            }}
          />
          <p className="promise">
            <Icon name="shield" size={20} /> Nothing is ordered until you say yes.
          </p>
        </aside>
      </div>
      {/* The chat and the order card say this too. */}
      {justPlaced && (
        <div className="placed" aria-hidden="true">
          <ClosingTiffin />
          <p>Order placed</p>
        </div>
      )}
      {showProfile && (
        <ProfileDialog
          api={api}
          onClose={() => setShowProfile(false)}
          onSaved={actions.profileSaved}
          onSignedOut={onSignedOut}
        />
      )}
    </div>
  );
}

const PLACED_FOR = 2600; // milliseconds

/** True for a moment after an order is placed, but not when the page finds an old one. */
function useJustPlaced({ loaded, order }: State): boolean {
  const known = useRef<string | null | undefined>(undefined);
  const [shown, setShown] = useState<string | null>(null);
  const id = order?.id ?? null;
  const isNew = order?.status === "PLACED";
  useEffect(() => {
    if (!loaded) return;
    if (known.current !== undefined && known.current !== id && isNew) setShown(id);
    known.current = id;
  }, [loaded, id, isNew]);
  useEffect(() => {
    if (!shown) return;
    const timer = setTimeout(() => setShown(null), PLACED_FOR);
    return () => clearTimeout(timer);
  }, [shown]);
  return shown !== null;
}

function useOnline(): boolean {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return online;
}
