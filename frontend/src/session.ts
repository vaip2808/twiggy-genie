import { type Dispatch, useCallback, useEffect, useMemo, useReducer, useRef } from "react";

import { type Api, ApiError } from "./api";
import type {
  Cart,
  ChatEvent,
  ChatHistory,
  Order,
  OrderStatus,
  Preview,
  Profile,
  RestaurantHit,
  Usual,
} from "./types";

export interface Step {
  id: number;
  text: string;
  state: "running" | "ok" | "failed";
}

export type Entry =
  | { kind: "user"; text: string }
  | { kind: "genie"; text: string; steps: Step[]; restaurants?: RestaurantHit[] }
  | { kind: "notice"; text: string; code?: string }
  | { kind: "order"; order: Order }; // one live card per order

export interface State {
  loaded: boolean;
  busy: boolean;
  entries: Entry[];
  cart: Cart | null;
  preview: Preview | null;
  /** The user said yes once; orders above ₹2,000 need another. */
  askedAgain: boolean;
  order: Order | null;
  /** For the greeting, and what the welcome screen offers. */
  profile: Profile | null;
  usual: Usual | null;
  restaurants: RestaurantHit[];
}

export const initialState: State = {
  loaded: false,
  busy: false,
  entries: [],
  cart: null,
  preview: null,
  askedAgain: false,
  order: null,
  profile: null,
  usual: null,
  restaurants: [],
};

type Welcome = Pick<State, "profile" | "usual" | "restaurants">;

export type Action =
  | {
      type: "loaded";
      history: ChatHistory;
      cart: Cart;
      order: Order | null;
      welcome: Welcome;
    }
  | { type: "welcome"; welcome: Welcome }
  | { type: "synced"; history: ChatHistory; cart: Cart }
  | { type: "sent"; text: string }
  | { type: "unsent" }
  | { type: "event"; event: ChatEvent }
  | { type: "finished" }
  | { type: "notice"; text: string; code?: string }
  | { type: "cart"; cart: Cart }
  | { type: "order"; order: Order }
  | { type: "ordered"; order: Order }
  | { type: "dismissed" }
  | { type: "cleared" };

const RUNNING: Record<string, string> = {
  search_restaurants: "Searching restaurants",
  get_menu: "Reading the menu",
  add_to_cart: "Adding to the cart",
  update_cart_item: "Updating the cart",
  get_usual_order: "Looking up your usual",
  view_cart: "Checking the cart",
  preview_order: "Preparing a preview",
  place_order: "Placing the order",
  track_order: "Checking the order",
  cancel_order: "Cancelling the order",
};

const DONE: Record<string, string> = {
  search_restaurants: "Searched restaurants",
  get_menu: "Read the menu",
  add_to_cart: "Updated the cart",
  update_cart_item: "Updated the cart",
  get_usual_order: "Looked up your usual",
  view_cart: "Checked the cart",
  preview_order: "Prepared a preview",
  place_order: "Tried to place the order",
  track_order: "Checked the order",
  cancel_order: "Tried to cancel the order",
};

function fromHistory(history: ChatHistory): Entry[] {
  return history.messages.map((m) =>
    m.role === "user"
      ? { kind: "user", text: m.text }
      : {
          kind: "genie",
          text: m.text,
          steps: m.tools.map((tool, id) => ({
            id,
            text: DONE[tool] ?? "Used a tool",
            state: "ok",
          })),
          restaurants: m.restaurants,
        },
  );
}

/** Where the newest reply is. Order updates can arrive below it while it is written. */
export const replyIndex = (entries: Entry[]) =>
  entries.findLastIndex((e) => e.kind === "genie");

/** Change the reply being written. */
function reply(state: State, change: (e: Entry & { kind: "genie" }) => Entry): State {
  const index = replyIndex(state.entries);
  const entry = state.entries[index];
  if (entry?.kind !== "genie") return state;
  return { ...state, entries: state.entries.with(index, change(entry)) };
}

export const UPDATE_TEXT: Record<OrderStatus, (order: Order) => string> = {
  PLACED: (o) => `Your order from ${o.restaurant_name} is placed.`,
  ACCEPTED: (o) => `${o.restaurant_name} accepted your order.`,
  PREPARING: () => "Your food is being prepared.",
  OUT_FOR_DELIVERY: () => "Your food is on its way.",
  DELIVERED: () => "Your food has been delivered. Enjoy!",
  CANCELLED: () => "Your order was cancelled.",
};

/** Follow this order. Its card moves to the end of the chat, where people look. */
function showOrder(state: State, order: Order): State {
  const others = state.entries.filter((e) => e.kind !== "order" || e.order.id !== order.id);
  return { ...state, order, entries: [...others, { kind: "order", order }] };
}

/** The followed order may have a new status. */
function onOrder(state: State, order: Order): State {
  if (state.order?.id !== order.id) return showOrder(state, order);
  const known = state.order.events;
  if (order.events.length < known.length) return state; // an older answer came late
  // Nothing new to tell: don't move the card.
  if (order.events.length === known.length) return { ...state, order };
  return showOrder(state, order);
}

function onEvent(state: State, event: ChatEvent): State {
  switch (event.type) {
    case "text":
      return reply(state, (e) => ({ ...e, text: e.text + event.data.text }));
    case "tool_start": {
      const { step, tool } = event.data;
      const text = RUNNING[tool] ?? "Using a tool";
      return reply(state, (e) => ({
        ...e,
        // Text before a tool call is a separate thought from the text after it.
        text: e.text && `${e.text.trimEnd()}\n`,
        steps: [...e.steps, { id: step, text, state: "running" }],
      }));
    }
    case "tool_end": {
      const { step, ok, summary } = event.data;
      return reply(state, (e) => ({
        ...e,
        steps: e.steps.map((s) =>
          s.id === step ? { id: step, text: summary, state: ok ? "ok" : "failed" } : s,
        ),
      }));
    }
    case "restaurants":
      return reply(state, (e) => ({ ...e, restaurants: event.data.restaurants }));
    case "cart":
      return { ...state, cart: event.data };
    case "preview":
      return { ...state, preview: event.data, askedAgain: false };
    case "confirm_again":
      return { ...state, askedAgain: true };
    case "order":
      return { ...showOrder(state, event.data), preview: null, askedAgain: false };
    case "error":
      return reducer(state, {
        type: "notice",
        text: event.data.message,
        code: event.data.code,
      });
    case "done":
      return state;
  }
}

export function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "loaded": {
      const loaded: State = {
        ...initialState,
        loaded: true,
        busy: action.history.answering,
        entries: action.history.answering
          ? [...fromHistory(action.history), { kind: "genie", text: "", steps: [] }]
          : fromHistory(action.history),
        cart: action.cart,
        preview: action.history.preview,
        askedAgain: action.history.asked_again,
        ...action.welcome,
      };
      return action.order ? showOrder(loaded, action.order) : loaded;
    }
    case "welcome":
      return { ...state, ...action.welcome };
    case "synced":
      return {
        ...state,
        cart: action.cart,
        preview: action.history.preview,
        askedAgain: action.history.asked_again,
      };
    case "sent":
      return {
        ...state,
        busy: true,
        entries: [
          ...state.entries,
          { kind: "user", text: action.text },
          { kind: "genie", text: "", steps: [] },
        ],
      };
    case "unsent":
      return {
        ...state,
        entries: state.entries.toSpliced(replyIndex(state.entries) - 1, 2),
      };
    case "event":
      return onEvent(state, action.event);
    case "finished": {
      const index = replyIndex(state.entries);
      const entry = state.entries[index];
      const empty = entry?.kind === "genie" && !entry.text && !entry.steps.length;
      return {
        ...state,
        busy: false,
        entries: empty ? state.entries.toSpliced(index, 1) : state.entries,
      };
    }
    case "notice":
      return {
        ...state,
        entries: [
          ...state.entries,
          { kind: "notice", text: action.text, code: action.code },
        ],
      };
    case "cart":
      return { ...state, cart: action.cart };
    case "order":
      return onOrder(state, action.order);
    case "ordered":
      return { ...showOrder(state, action.order), preview: null, askedAgain: false };
    case "dismissed":
      return { ...state, preview: null, askedAgain: false };
    case "cleared":
      return {
        ...state,
        entries: state.entries.filter((e) => e.kind === "order"),
        preview: null,
        askedAgain: false,
      };
  }
}

const RECONNECT_AFTER = 3000;
const CHECK_REPLY_EVERY = 2000;
const isMoving = (order: Order | null) =>
  order !== null && order.status !== "DELIVERED" && order.status !== "CANCELLED";

/** The chat, cart and latest order of the signed-in user. */
export function useSession(api: Api, onSignedOut: () => void) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const abort = useRef<AbortController | null>(null);
  const running = useRef(false); // set at once, unlike state.busy

  const report = useCallback(
    (error: unknown) => {
      if (error instanceof ApiError && error.status === 401) onSignedOut();
      else if (error instanceof ApiError)
        dispatch({ type: "notice", text: error.message, code: error.code });
      else throw error;
    },
    [onSignedOut],
  );

  /** The server decides which preview can still be ordered, so ask it. */
  const sync = useCallback(async () => {
    const [history, cart] = await Promise.all([api.history(), api.cart()]);
    dispatch({ type: "synced", history, cart });
  }, [api]);

  /** Only shortcuts, so the page works without them. */
  const getWelcome = useCallback(async (): Promise<Welcome> => {
    const [profile, usual, restaurants] = await Promise.all([
      api.profile().catch(() => null),
      api.usual().catch(() => null),
      api.restaurants().catch(() => []),
    ]);
    return { profile, usual, restaurants };
  }, [api]);

  const load = useCallback(async () => {
    try {
      const [history, cart, order, welcome] = await Promise.all([
        api.history(),
        api.cart(),
        api.latestOrder(),
        getWelcome(),
      ]);
      const moving = isMoving(order) ? order : null;
      dispatch({ type: "loaded", history, cart, order: moving, welcome });
    } catch (error) {
      report(error);
    }
  }, [api, getWelcome, report]);

  useEffect(() => {
    void load();
    return () => abort.current?.abort();
  }, [load]);

  /** Returns false if the message never reached Genie, so it can be sent again. */
  const talk = useCallback(
    async (body: { message: string } | { confirm: string }): Promise<boolean> => {
      if (running.current) return false;
      running.current = true;
      const controller = (abort.current = new AbortController());
      const text = "message" in body ? body.message : "Yes, place the order.";
      let accepted = false;
      dispatch({ type: "sent", text });
      try {
        await api.chat(
          body,
          (event) => {
            accepted = true;
            dispatch({ type: "event", event });
          },
          controller.signal,
        );
      } catch (error) {
        if (controller.signal.aborted) return true;
        accepted ||= error instanceof ApiError && error.code === "dropped";
        if (!accepted) dispatch({ type: "unsent" });
        report(error);
      } finally {
        running.current = false;
        if (!controller.signal.aborted) {
          await sync().catch(() => {}); // the events already gave us a good copy
          dispatch({ type: "finished" });
        }
      }
      return accepted;
    },
    [api, report, sync],
  );

  // The page was reloaded while Genie was answering: wait for the finished reply.
  useEffect(() => {
    if (!state.busy || running.current) return;
    const timer = setTimeout(load, CHECK_REPLY_EVERY);
    return () => clearTimeout(timer);
  }, [state, load]);

  const act = useCallback(
    async (work: () => Promise<void>) => {
      try {
        await work();
      } catch (error) {
        report(error);
      }
    },
    [report],
  );

  const changeCart = useCallback(
    (work: () => Promise<Cart>) =>
      act(async () => {
        dispatch({ type: "cart", cart: await work() });
        dispatch({ type: "dismissed" }); // the preview showed the old cart
      }),
    [act],
  );

  const actions = useMemo(
    () => ({
      say: (message: string) => talk({ message }),
      confirm: (id: string) => talk({ confirm: id }),
      add: (dishId: string) => changeCart(() => api.addItem(dishId)),
      /** Only one restaurant fits in a cart. */
      replaceCart: async (dishId: string) => {
        await changeCart(api.clearCart);
        await changeCart(() => api.addItem(dishId));
      },
      setQuantity: (dishId: string, quantity: number) =>
        changeCart(() => api.setQuantity(dishId, quantity)),
      dismissPreview: () =>
        act(async () => {
          await api.dismissPreview();
          dispatch({ type: "dismissed" });
        }),
      /** A preview of the cart cancels the one in the chat. */
      reviewed: () => dispatch({ type: "dismissed" }),
      /** An order placed from the cart, not the chat. */
      ordered: (order: Order) =>
        act(async () => {
          dispatch({ type: "ordered", order });
          dispatch({ type: "cart", cart: await api.cart() });
        }),
      /** A past order was put in the cart. */
      cartFilled: (cart: Cart) => {
        dispatch({ type: "cart", cart });
        dispatch({ type: "dismissed" });
      },
      /** The followed order was changed on another page. */
      orderChanged: (order: Order) => dispatch({ type: "order", order }),
      cancelOrder: (id: string) =>
        act(async () => dispatch({ type: "order", order: await api.cancelOrder(id) })),
      clearChat: () =>
        act(async () => {
          await api.clearChat();
          dispatch({ type: "cleared" });
          dispatch({ type: "welcome", welcome: await getWelcome() });
        }),
      /** A new diet, allergy or city changes what can be offered. */
      profileSaved: () =>
        act(async () => {
          const [welcome] = await Promise.all([getWelcome(), sync()]);
          dispatch({ type: "welcome", welcome });
        }),
      load,
    }),
    [act, api, changeCart, getWelcome, load, sync, talk],
  );

  useTracking(api, state.order, dispatch);
  return { state, actions };
}

/** The server pushes every new status. If the connection drops, ask once and reconnect. */
function useTracking(api: Api, order: Order | null, dispatch: Dispatch<Action>) {
  const id = isMoving(order) ? order!.id : null;
  useEffect(() => {
    if (id === null) return;
    const stopped = new AbortController();
    const show = (latest: Order) => {
      if (!stopped.signal.aborted) dispatch({ type: "order", order: latest });
    };
    const follow = async () => {
      while (!stopped.signal.aborted) {
        try {
          await api.followOrder(id, show, stopped.signal).catch(() => {});
          if (stopped.signal.aborted) return;
          await new Promise((resolve) => setTimeout(resolve, RECONNECT_AFTER));
          if (!stopped.signal.aborted) show(await api.order(id));
        } catch (error) {
          if (error instanceof ApiError && error.status === 401) return;
        }
      }
    };
    void follow();
    return () => stopped.abort();
  }, [api, id, dispatch]);
}
