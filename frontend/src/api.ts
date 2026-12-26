import type {
  Cart,
  ChatEvent,
  ChatHistory,
  MenuDish,
  Order,
  Place,
  Preferences,
  Preview,
  Profile,
  RestaurantHit,
  Usual,
} from "./types";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    /** Like the dish that was refused, and why. */
    readonly details: { dish_id?: string; reasons?: string[] } = {},
  ) {
    super(message);
  }
}

const OFFLINE = "Can't reach Twiggy. Check your connection and try again.";

async function toError(response: Response): Promise<ApiError> {
  let error: { code?: string; message?: string; details?: unknown } = {};
  try {
    error = (await response.json()).error ?? {};
  } catch {
    // Not JSON: a proxy answered because the API is down.
  }
  let message = error.message ?? OFFLINE;
  if (error.code === "invalid_input" && Array.isArray(error.details)) {
    const problems = error.details as { field: (string | number)[]; message: string }[];
    message = problems
      .map((p) => `${p.field.slice(1).join(" ") || "Request"}: ${p.message}`)
      .join(". ");
  }
  const details = Array.isArray(error.details) ? {} : (error.details ?? {});
  return new ApiError(response.status, error.code ?? "unavailable", message, details);
}

async function send(
  method: string,
  path: string,
  token: string | null,
  body?: unknown,
  signal?: AbortSignal,
): Promise<Response> {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers,
      signal,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError(0, "offline", OFFLINE);
  }
  if (!response.ok) throw await toError(response);
  return response;
}

async function json<T>(...args: Parameters<typeof send>): Promise<T> {
  const response = await send(...args);
  return response.status === 204 ? (undefined as T) : response.json();
}

const SILENT_FOR = 40_000;

type SignupFields = Preferences & { name: string; email: string; password: string };

export const login = (email: string, password: string) =>
  json<{ token: string }>("POST", "/auth/login", null, { email, password });
export const signup = (fields: SignupFields) =>
  json<{ token: string }>("POST", "/auth/signup", null, fields);

/** Everything a signed-in user can do. */
export function createApi(token: string) {
  const call = <T>(method: string, path: string, body?: unknown) =>
    json<T>(method, path, token, body);
  return {
    logout: () => call<void>("POST", "/auth/logout"),
    profile: () => call<Profile>("GET", "/profile"),
    saveProfile: (changes: Preferences & { name: string | null }) =>
      call<Profile>("PATCH", "/profile", changes),
    cart: () => call<Cart>("GET", "/cart"),
    addItem: (dishId: string) => call<Cart>("POST", "/cart/items", { dish_id: dishId }),
    clearCart: () => call<Cart>("DELETE", "/cart"),
    setQuantity: (dishId: string, quantity: number) =>
      quantity > 0
        ? call<Cart>("PATCH", `/cart/items/${dishId}`, { quantity })
        : call<Cart>("DELETE", `/cart/items/${dishId}`),
    history: () => call<ChatHistory>("GET", "/chat"),
    clearChat: () => call<void>("DELETE", "/chat"),
    dismissPreview: () => call<void>("DELETE", "/chat/preview"),
    latestOrder: async () =>
      (await call<{ orders: Order[] }>("GET", "/orders?limit=1")).orders[0] ?? null,
    /** Past orders, newest first. */
    orders: (offset: number) =>
      call<{ total: number; orders: Order[] }>("GET", `/orders?limit=10&offset=${offset}`),
    /** Fills the cart with a past order, or changes nothing. */
    orderAgain: (id: string, replaceCart: boolean) =>
      call<Cart>("POST", `/orders/${id}/again`, { replace_cart: replaceCart }),
    order: (id: string) => call<Order>("GET", `/orders/${id}`),
    usual: () => call<Usual>("GET", "/orders/usual"),
    restaurants: async () =>
      (await call<{ restaurants: RestaurantHit[] }>("GET", "/restaurants?limit=50"))
        .restaurants,
    /** Every restaurant in the city, or those that match a search. */
    browse: async (text: string) => {
      const query = new URLSearchParams({ limit: "100", include_closed: "true" });
      if (text) query.set("text", text);
      return (await call<{ restaurants: Place[] }>("GET", `/restaurants?${query}`))
        .restaurants;
    },
    menu: (id: string) => call<{ dishes: MenuDish[] }>("GET", `/restaurants/${id}/menu`),
    previewOrder: () => call<Preview>("POST", "/orders/preview"),
    /** Above ₹2,000 the server refuses the first try and asks for a second yes. */
    placeOrder: (confirmationId: string, confirmHighValue: boolean) =>
      call<Order>("POST", "/orders", {
        confirmation_id: confirmationId,
        confirm_high_value: confirmHighValue,
      }),
    /** Calls onOrder for every new status. Returns when the server ends the stream. */
    followOrder: async (
      id: string,
      onOrder: (order: Order) => void,
      signal: AbortSignal,
    ) => {
      const connection = new AbortController();
      const stop = () => connection.abort();
      signal.addEventListener("abort", stop);
      // The server sends something every 14 seconds, so silence means a dead connection.
      let silence = setTimeout(stop, SILENT_FOR);
      const heard = () => {
        clearTimeout(silence);
        silence = setTimeout(stop, SILENT_FOR);
      };
      try {
        const path = `/orders/${id}/events`;
        const response = await send("GET", path, token, undefined, connection.signal);
        for await (const event of readEvents(response.body!, heard))
          if (event.type === "order") onOrder(event.data);
      } finally {
        clearTimeout(silence);
        signal.removeEventListener("abort", stop);
      }
    },
    cancelOrder: (id: string) => call<Order>("POST", `/orders/${id}/cancel`),
    chat: async (
      body: { message: string } | { confirm: string },
      onEvent: (event: ChatEvent) => void,
      signal: AbortSignal,
    ) => {
      const response = await send("POST", "/chat", token, body, signal);
      let finished = false;
      try {
        for await (const event of readEvents(response.body!)) {
          finished ||= event.type === "done" || event.type === "error";
          onEvent(event);
        }
      } catch (error) {
        if (signal.aborted) throw error;
      }
      if (!finished) {
        const message = "The connection dropped. Check the cart before you try again.";
        throw new ApiError(0, "dropped", message);
      }
    },
  };
}

export type Api = ReturnType<typeof createApi>;

/** Parse server-sent events, which can be split anywhere between chunks. */
export async function* readEvents(
  body: ReadableStream<Uint8Array>,
  onData?: () => void,
): AsyncGenerator<ChatEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) return;
    onData?.();
    buffer += decoder.decode(value, { stream: true });
    const blocks = buffer.split("\n\n");
    buffer = blocks.pop()!;
    for (const block of blocks) {
      let type = "";
      let data = "";
      for (const line of block.split("\n")) {
        if (line.startsWith("event: ")) type = line.slice(7);
        if (line.startsWith("data: ")) data += line.slice(6);
      }
      if (type) yield { type, data: JSON.parse(data) } as ChatEvent;
    }
  }
}
