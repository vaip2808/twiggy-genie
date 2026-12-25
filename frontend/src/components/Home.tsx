import { useCallback, useEffect, useRef, useState } from "react";

import type { Api } from "../api";
import { rupees } from "../format";
import { type State, useSession } from "../session";
import { Browse } from "./Browse";
import { Chat } from "./Chat";
import { Icon, Logo } from "./Icon";
import { OrderCard, STATUS_TEXT } from "./OrderCard";
import { ClosingTiffin } from "./Pictures";
import { ProfileDialog } from "./ProfileDialog";
import { ReviewDialog } from "./ReviewDialog";
import { Tiffin } from "./Tiffin";

const GENIE_STATUS = {
  ready: "Genie ready",
  busy: "Thinking",
  resting: "Daily limit reached",
  offline: "Offline",
};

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
  const [reviewing, setReviewing] = useState(false);
  const [view, setView] = useState<"chat" | "browse">("chat");
  const [browsed, setBrowsed] = useState(false); // loaded on the first visit, then kept
  const [profileVersion, setProfileVersion] = useState(0);
  const [read, setRead] = useState(0); // entries seen before leaving the chat

  // A new object every time, so the same request can be asked for twice.
  const [ask, setAsk] = useState<{ text: string } | null>(null);
  const online = useOnline();
  const justPlaced = useJustPlaced(state);

  const { cart, order } = state;
  const failed = !state.loaded && state.entries.length > 0;
  const last = state.entries.at(-1);
  const resting = last?.kind === "notice" && last.code === "daily_limit";
  const status =
    !online || failed ? "offline" : state.busy ? "busy" : resting ? "resting" : "ready";
  // The chat, where problems are written, is hidden while browsing.
  const problem =
    view === "browse" && state.entries.length > read && last?.kind === "notice";
  const count = cart?.items.reduce((sum, item) => sum + item.quantity, 0) ?? 0;
  const summary = count
    ? `Cart: ${count} ${count === 1 ? "item" : "items"}, ${rupees(cart!.total)}`
    : order
      ? `Order: ${STATUS_TEXT[order.status]}`
      : "Cart is empty";

  function show(next: "chat" | "browse") {
    setView(next);
    setShowCart(false);
    setRead(state.entries.length);
    if (next === "browse") setBrowsed(true);
  }

  const dishes = cart?.items.length ?? 0;
  return (
    <div className="home">
      <header className="top">
        <h1 className="brand">
          <Logo />
        </h1>
        <nav>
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
        <span>
          {showCart ? (view === "chat" ? "Back to chat" : "Back to browsing") : "View"}
        </span>
      </button>
      <div className={showCart ? "columns columns-cart" : "columns"}>
        <div className="workspace">
          <header className="box-top">
            <nav className="views" aria-label="Ways to order">
              <button
                aria-current={view === "chat" ? "page" : undefined}
                onClick={() => show("chat")}
              >
                <Icon name="send" size={20} /> Genie chat
              </button>
              <button
                aria-current={view === "browse" ? "page" : undefined}
                onClick={() => show("browse")}
              >
                <Icon name="store" size={20} /> Browse restaurants
              </button>
            </nav>
            {state.entries.length > 0 && (
              <button
                className="new-chat"
                onClick={actions.clearChat}
                disabled={state.busy}
              >
                <Icon name="add" size={20} /> New chat
              </button>
            )}
            <p className={`genie-status genie-${status}`}>{GENIE_STATUS[status]}</p>
          </header>
          <div className="view" hidden={view !== "chat"}>
            <Chat
              state={state}
              actions={actions}
              ask={ask}
              onBrowse={() => show("browse")}
            />
          </div>
          {browsed && (
            <div className="view" hidden={view !== "browse"}>
              <Browse
                key={profileVersion}
                api={api}
                cart={cart}
                disabled={state.busy}
                actions={actions}
              />
            </div>
          )}
          {problem && (
            <div className="notice toast" role="alert">
              <p>{last.text}</p>
              <button className="button-link" onClick={() => setRead(state.entries.length)}>
                Close
              </button>
            </div>
          )}
        </div>
        <aside id="cart" aria-label="Cart and order">
          <header className="box-top">
            <h2 id="cart-title">Your cart</h2>
            <span className="count">
              {dishes} {dishes === 1 ? "dish" : "dishes"}
            </span>
          </header>
          <div className="cart-body">
            {order && (
              <OrderCard order={order} onCancel={() => actions.cancelOrder(order.id)} />
            )}
            <Tiffin
              cart={cart}
              disabled={state.busy}
              onQuantity={actions.setQuantity}
              onAsk={(text) => {
                setAsk({ text });
                show("chat");
              }}
              onReview={() => {
                actions.reviewed();
                setReviewing(true);
              }}
            />
            <p className="promise">
              <Icon name="shield" size={20} /> Nothing is ordered until you say yes.
            </p>
          </div>
        </aside>
      </div>
      {/* The chat and the order card say this too. */}
      {justPlaced && (
        <div className="placed" aria-hidden="true">
          <ClosingTiffin />
          <p>Order placed</p>
        </div>
      )}
      {reviewing && (
        <ReviewDialog
          api={api}
          onClose={() => setReviewing(false)}
          onOrdered={(placed) => {
            setReviewing(false);
            void actions.ordered(placed);
          }}
        />
      )}
      {showProfile && (
        <ProfileDialog
          api={api}
          onClose={() => setShowProfile(false)}
          onSaved={() => {
            setProfileVersion((n) => n + 1);
            return actions.profileSaved();
          }}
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
