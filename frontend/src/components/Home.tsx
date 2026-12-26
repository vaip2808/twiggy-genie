import { useCallback, useEffect, useRef, useState } from "react";

import type { Api } from "../api";
import { rupees } from "../format";
import { type State, useSession } from "../session";
import { Browse } from "./Browse";
import { Chat } from "./Chat";
import { Icon, Logo } from "./Icon";
import { OrderCard, STATUS_TEXT } from "./OrderCard";
import { ClosingTiffin } from "./Pictures";
import { ProfilePage } from "./ProfilePage";
import { ReviewDialog } from "./ReviewDialog";
import { Tiffin } from "./Tiffin";

const GENIE_STATUS = {
  ready: "Genie ready",
  busy: "Thinking",
  resting: "Daily limit reached",
  offline: "Offline",
};

type View = "chat" | "browse" | "profile";
const BACK_TO = {
  chat: "Back to chat",
  browse: "Back to browsing",
  profile: "Back to profile",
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
  const [showCart, setShowCart] = useState(false); // only matters on small screens
  const [reviewing, setReviewing] = useState(false);
  const [view, setView] = useState<View>("chat");
  const [browsed, setBrowsed] = useState(false); // loaded on the first visit, then kept
  const [profileVersion, setProfileVersion] = useState(0);
  const [read, setRead] = useState(0); // entries seen before leaving the chat

  // A new object every time, so the same request can be asked for twice.
  const [ask, setAsk] = useState<{ text: string } | null>(null);
  const unsaved = useRef(false); // the profile page has changes that aren't saved
  const [leaveTo, setLeaveTo] = useState<{ go: () => void } | null>(null);
  const online = useOnline();
  const justPlaced = useJustPlaced(state);

  const { cart, order } = state;
  const failed = !state.loaded && state.entries.length > 0;
  const last = state.entries.at(-1);
  const resting = last?.kind === "notice" && last.code === "daily_limit";
  const status =
    !online || failed ? "offline" : state.busy ? "busy" : resting ? "resting" : "ready";
  // The chat, where problems are written, is hidden while browsing.
  const problem = view !== "chat" && state.entries.length > read && last?.kind === "notice";
  const count = cart?.items.reduce((sum, item) => sum + item.quantity, 0) ?? 0;
  const summary = count
    ? `Cart: ${count} ${count === 1 ? "item" : "items"}, ${rupees(cart!.total)}`
    : order
      ? `Order: ${STATUS_TEXT[order.status]}`
      : "Cart is empty";

  /** Asks first if that would lose changes to the profile. */
  function leave(go: () => void) {
    if (unsaved.current) setLeaveTo({ go });
    else go();
  }

  function show(next: View) {
    if (next === view) return setShowCart(false);
    leave(() => open(next));
  }

  function open(next: View) {
    unsaved.current = false;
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
          <button
            aria-current={view === "profile" ? "page" : undefined}
            onClick={() => show("profile")}
          >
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
        <span>{showCart ? BACK_TO[view] : "View"}</span>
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
            {state.entries.some((e) => e.kind !== "order") && (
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
          {view === "profile" && (
            <div className="view">
              <ProfilePage
                api={api}
                cart={cart}
                order={order}
                disabled={state.busy}
                actions={actions}
                unsaved={unsaved}
                onSaved={() => {
                  setProfileVersion((n) => n + 1);
                  void actions.profileSaved();
                }}
                onViewCart={() => setShowCart(true)}
                onBrowse={() => show("browse")}
                onLeave={leave}
                onSignedOut={onSignedOut}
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
      {leaveTo && (
        <LeaveDialog
          onStay={() => setLeaveTo(null)}
          onLeave={() => {
            setLeaveTo(null);
            leaveTo.go();
          }}
        />
      )}
    </div>
  );
}

function LeaveDialog({ onStay, onLeave }: { onStay: () => void; onLeave: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  return (
    <dialog ref={dialog} className="dialog leave" aria-labelledby="leave" onClose={onStay}>
      <h2 id="leave">Leave without saving?</h2>
      <p>The changes to your profile will be lost.</p>
      <footer>
        <button className="button-primary" onClick={onStay}>
          Keep editing
        </button>
        <button className="button-link" onClick={onLeave}>
          Leave
        </button>
      </footer>
    </dialog>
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
