// The whole app in a simulated browser, with a fake API that streams real event text.
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { App } from "./App";
import { CuisinePicture } from "./components/Pictures";
import { dishPhoto, featured } from "./dishes";
import { logoColour } from "./components/RestaurantLogo";
import { FOOD } from "./food";
import { dayOf, meal } from "./format";
import type {
  Cart,
  ChatEvent,
  ChatHistory,
  Order,
  OrderStatus,
  MenuDish,
  Place,
  Preview,
  RestaurantHit,
} from "./types";

const restaurant = { id: "R001", name: "Dosa Corner", cuisine: "South Indian" };
const line = {
  dish_id: "D1",
  name: "Masala Dosa",
  price: 200,
  quantity: 1,
  line_total: 200,
};
const cart: Cart = {
  restaurant,
  items: [{ ...line, blocked_reasons: [] }],
  total: 200,
  eta_minutes: 25,
};
const dosaCorner: RestaurantHit = {
  ...restaurant,
  rating: 4.4,
  eta_minutes: 18,
  lowest_price: 90,
  top_dishes: [
    { id: "D1", name: "Masala Dosa", price: 200, eta_minutes: 26, allergens: [] },
    {
      id: "D2",
      name: "Ghee Idli",
      price: 90,
      eta_minutes: 18,
      allergens: ["dairy", "tree_nut"],
    },
  ],
};
const noCart: Cart = { restaurant: null, items: [], total: 0, eta_minutes: null };
const preview: Preview = {
  confirmation_id: "abc",
  expires_at: new Date(Date.now() + 600_000).toISOString(),
  restaurant,
  items: [line],
  total: 200,
  address: "12 MG Road",
  eta_minutes: 25,
  over_budget: true,
  needs_second_confirmation: false,
  warnings: ["This is over your budget."],
};
const order: Order = {
  id: "o1",
  status: "PLACED",
  restaurant_id: "R001",
  restaurant_name: "Dosa Corner",
  cuisine: "South Indian",
  items: [line],
  total: 200,
  address: "12 MG Road",
  placed_at: "2026-01-15T14:30:00Z",
  estimated_delivery_at: "2026-01-15T15:05:00Z",
  can_cancel: true,
  events: [{ status: "PLACED", at: "2026-01-15T14:30:00Z" }],
};

const place = (changes: Partial<Place>): Place => ({
  ...dosaCorner,
  city: "Pune",
  open_hours: "10:00-23:00",
  is_open_now: true,
  matching_dishes: 2,
  ...changes,
});
const menuDish = (changes: Partial<MenuDish>): MenuDish => ({
  ...dosaCorner.top_dishes[0]!,
  veg_type: "veg",
  spice_level: 1,
  allowed: true,
  blocked_reasons: [],
  ...changes,
});

const asha = {
  ...{ name: "Asha Rao", email: "a@example.com", address: "12 FC Road" },
  ...{ city: "Pune", diet: "nonveg", allergens: [], budget: null },
};

type Call = { method: string; path: string; body: any; token: string | null };
let calls: Call[];
let server: {
  history: ChatHistory;
  cart: Cart;
  orders: Order[];
  restaurants: RestaurantHit[];
  /** Overrides the answer to one request, by "METHOD /path". */
  answers: Record<string, () => Response>;
};

const events = (...list: ChatEvent[]) =>
  list.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e.data)}\n\n`).join("");
const done: ChatEvent = { type: "done", data: { seconds: 1, tool_calls: 1 } };
const stream = (text: string) => new Response(text);
const fail = (status: number, code: string, message: string, details?: unknown) =>
  Response.json({ error: { code, message, details } }, { status });
const sent = (path: string) => calls.filter((c) => c.path === path && c.method !== "GET");

beforeEach(() => {
  // jsdom has no modal dialogs.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  localStorage.setItem("twiggy-token", "t1");
  calls = [];
  server = {
    history: { messages: [], preview: null, answering: false, asked_again: false },
    cart: noCart,
    orders: [],
    restaurants: [],
    answers: {},
  };
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const headers = init.headers as Record<string, string>;
    const path = url.replace("/api", "");
    const method = init.method!;
    calls.push({
      method,
      path,
      body: init.body ? JSON.parse(init.body as string) : undefined,
      token: headers.Authorization ?? null,
    });
    const answer = server.answers[`${method} ${path}`];
    if (answer) return answer();
    if (method === "DELETE") return new Response(null, { status: 204 });
    if (path === "/chat") return Response.json(server.history);
    if (path === "/cart") return Response.json(server.cart);
    if (path.startsWith("/restaurants?"))
      return Response.json({ restaurants: server.restaurants });
    if (path === "/profile") return Response.json(asha);
    if (path === "/orders/usual")
      return Response.json({ restaurant: null, can_order_now: false });
    if (path.endsWith("/events")) return new Response(new ReadableStream()); // stays open
    if (path.startsWith("/orders?")) return Response.json({ orders: server.orders });
    throw new Error(`unexpected request ${method} ${path}`);
  });
});
afterEach(() => {
  cleanup();
  localStorage.clear();
});

async function say(user: ReturnType<typeof userEvent.setup>, text: string) {
  await screen.findByRole("log");
  await screen.findByText("Your cart");
  await user.type(screen.getByLabelText("Message to Genie"), `${text}{Enter}`);
}

test("shows the reply, what Genie did, the cart and the preview", async () => {
  const user = userEvent.setup();
  render(<App />);
  server.answers["POST /chat"] = () => {
    server.cart = cart;
    server.history.preview = preview;
    return stream(
      events(
        { type: "tool_start", data: { step: 1, tool: "search_restaurants" } },
        {
          type: "tool_end",
          data: { step: 1, tool: "search_restaurants", ok: true, summary: "4 found" },
        },
        { type: "cart", data: cart },
        { type: "preview", data: preview },
        { type: "text", data: { text: "Shall I " } },
        { type: "text", data: { text: "order **it**? <b>x</b>" } },
        done,
      ),
    );
  };
  await say(user, "a dosa");
  expect(await screen.findByText("4 found")).toBeTruthy();
  expect(screen.getByText("a dosa")).toBeTruthy();
  expect(screen.getByText("it").tagName).toBe("STRONG");
  expect(screen.getByText(/<b>x<\/b>/)).toBeTruthy(); // stays text, never HTML
  const card = await screen.findByRole("region", { name: "Check your order" });
  for (const text of ["12 MG Road", "This is over your budget."])
    expect(within(card).getByText(text)).toBeTruthy();
  expect(sent("/chat")[0]).toMatchObject({
    body: { message: "a dosa" },
    token: "Bearer t1",
  });
});

test("Confirm sends the confirmation id and shows the order", async () => {
  server.history.preview = preview;
  server.cart = cart;
  const user = userEvent.setup();
  render(<App />);
  server.answers["POST /chat"] = () => {
    server.cart = noCart;
    server.history.preview = null;
    return stream(events({ type: "order", data: order }, done));
  };
  await user.click(await screen.findByRole("button", { name: "Confirm order" }));
  expect(await screen.findByText("Your order from Dosa Corner")).toBeTruthy();
  expect(sent("/chat").map((c) => c.body)).toEqual([{ confirm: "abc" }]);
  expect(screen.getByText("Order placed")).toBeTruthy();
  await waitFor(() => expect(screen.queryByText("Order placed")).toBeNull(), {
    timeout: 4000,
  });
  await waitFor(() => expect(screen.queryByText("Check your order")).toBeNull());
});

test("an order above ₹2,000 needs a second press", async () => {
  const big = { ...preview, total: 3430, needs_second_confirmation: true };
  server.history.preview = big;
  const user = userEvent.setup();
  render(<App />);
  server.answers["POST /chat"] = () => {
    server.history.asked_again = true;
    return stream(
      events({ type: "confirm_again", data: { confirmation_id: "abc" } }, done),
    );
  };
  await user.click(await screen.findByRole("button", { name: "Confirm order" }));
  expect(await screen.findByText("Confirm ₹3,430 once more")).toBeTruthy();
  expect(sent("/chat")).toHaveLength(1);
  await user.click(screen.getByRole("button", { name: "Yes, order for ₹3,430" }));
  expect(sent("/chat")).toHaveLength(2);
});

test("Cancel tells the server, so a later yes can't order it", async () => {
  server.history.preview = preview;
  const user = userEvent.setup();
  render(<App />);
  await user.click(await screen.findByRole("button", { name: "Cancel" }));
  await waitFor(() => expect(screen.queryByText("Check your order")).toBeNull());
  expect(sent("/chat/preview")[0]!.method).toBe("DELETE");
});

test("an expired preview can't be confirmed", async () => {
  server.history.preview = { ...preview, expires_at: new Date(0).toISOString() };
  render(<App />);
  expect(await screen.findByText(/preview has expired/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Confirm order" })).toBeNull();
});

test("changing the cart removes the old preview", async () => {
  server.history.preview = preview;
  server.cart = cart;
  const two = { ...cart, items: [{ ...cart.items[0]!, quantity: 2 }], total: 400 };
  server.answers["PATCH /cart/items/D1"] = () => Response.json(two);
  server.answers["DELETE /cart/items/D1"] = () => Response.json(noCart);
  const user = userEvent.setup();
  render(<App />);
  await user.click(await screen.findByRole("button", { name: "One more" }));
  expect(await screen.findByText("₹400")).toBeTruthy();
  expect(screen.queryByText("Check your order")).toBeNull();
  expect(sent("/cart/items/D1")[0]!.body).toEqual({ quantity: 2 });

  await user.click(screen.getByRole("button", { name: "One less" }));
  expect(sent("/cart/items/D1")[1]!.body).toEqual({ quantity: 1 });
});

test("a refused message goes back in the box", async () => {
  server.answers["POST /chat"] = () =>
    fail(429, "too_many_requests", "Try again in 9 seconds.");
  const user = userEvent.setup();
  render(<App />);
  await say(user, "a dosa");
  expect((await screen.findByRole("alert")).textContent).toBe("Try again in 9 seconds.");
  const box = screen.getByLabelText<HTMLTextAreaElement>("Message to Genie");
  await waitFor(() => expect(box.value).toBe("a dosa"));
});

test("a dropped connection is reported and the cart is read again", async () => {
  const user = userEvent.setup();
  render(<App />);
  server.answers["POST /chat"] = () => {
    server.cart = cart;
    return stream(events({ type: "text", data: { text: "Looking" } }));
  };
  await say(user, "a dosa");
  expect((await screen.findByRole("alert")).textContent).toContain("connection dropped");
  expect(await screen.findByText("Masala Dosa")).toBeTruthy();
});

test("a reply being written during a reload appears when it is ready", async () => {
  server.history.answering = true;
  server.history.messages = [{ role: "user", text: "a dosa", tools: [] }];
  render(<App />);
  expect(await screen.findByText("Genie is thinking")).toBeTruthy();
  server.history.answering = false;
  server.history.messages.push({ role: "genie", text: "Found one", tools: ["get_menu"] });
  expect(await screen.findByText("Found one", {}, { timeout: 4000 })).toBeTruthy();
  expect(screen.queryByText("Genie is thinking")).toBeNull();
  expect(screen.getByText("Read the menu")).toBeTruthy();
});

test("an old session returns to the login page", async () => {
  server.answers["GET /chat"] = () => fail(401, "unauthorized", "Invalid token.");
  render(<App />);
  expect((await screen.findByRole("alert")).textContent).toContain("session has ended");
  expect(localStorage.getItem("twiggy-token")).toBeNull();
});

test("signing up sends the diet and allergies the user chose", async () => {
  localStorage.clear();
  server.answers["POST /auth/signup"] = () =>
    Response.json({ token: "new" }, { status: 201 });
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole("button", { name: "Create an account" }));
  await user.type(screen.getByLabelText("Your name"), " Asha Rao ");
  await user.type(screen.getByLabelText("Email"), "a@example.com");
  await user.type(screen.getByLabelText("Password"), "long enough");
  const next = () => user.click(screen.getByRole("button", { name: "Continue" }));
  await next();
  for (const radio of screen.getAllByRole<HTMLInputElement>("radio"))
    expect(radio.checked).toBe(false); // nothing is guessed
  await next();
  expect(screen.queryByLabelText("City")).toBeNull(); // a diet is needed first
  await user.click(screen.getByLabelText("Jain"));
  await user.click(screen.getByLabelText("Tree nuts"));
  await next();
  expect(sent("/auth/signup")).toHaveLength(0); // only at the end
  await user.selectOptions(screen.getByLabelText("City"), "Pune");
  await user.type(screen.getByLabelText("Delivery address"), "4 FC Road");
  await user.click(screen.getByRole("button", { name: "Create account" }));
  await screen.findByRole("heading", { name: /^Hey/ });
  expect(sent("/auth/signup")[0]!.body).toEqual({
    name: "Asha Rao",
    email: "a@example.com",
    password: "long enough",
    address: "4 FC Road",
    city: "Pune",
    diet: "jain",
    allergens: ["tree_nut"],
    budget: null,
  });
  expect(localStorage.getItem("twiggy-token")).toBe("new");
});

test("going back keeps the answers, and a taken email is asked for again", async () => {
  localStorage.clear();
  const taken = "An account with this email already exists.";
  server.answers["POST /auth/signup"] = () => fail(409, "conflict", taken);
  const user = userEvent.setup();
  render(<App />);
  const press = (name: string) => user.click(screen.getByRole("button", { name }));
  await press("Create an account");
  await user.type(screen.getByLabelText("Your name"), " Asha Rao ");
  await user.type(screen.getByLabelText("Email"), "a@example.com");
  await user.type(screen.getByLabelText("Password"), "long enough");
  await press("Show password");
  expect(screen.getByLabelText("Password")).toHaveProperty("type", "text");
  await press("Continue");
  expect(document.activeElement?.textContent).toBe("What do you eat?");
  await user.click(screen.getByLabelText("Veg"));
  await press("Back");
  expect(screen.getByLabelText("Password")).toHaveProperty("value", "long enough");
  await press("Continue");
  expect(screen.getByLabelText("Veg")).toHaveProperty("checked", true);
  await press("Continue");
  await user.selectOptions(screen.getByLabelText("City"), "Pune");
  await user.type(screen.getByLabelText("Delivery address"), "4 FC Road");
  await press("Create account");
  expect((await screen.findByRole("alert")).textContent).toBe(taken);
  expect(screen.getByLabelText("Email")).toHaveProperty("value", "a@example.com");
});

test.each([
  [false, true],
  [true, false],
])("less movement: %s, so the login video starts by itself: %s", (less, starts) => {
  localStorage.clear();
  vi.stubGlobal("matchMedia", () => ({ matches: less }));
  render(<App />);
  expect(document.querySelector("video")!.autoplay).toBe(starts);
  expect(document.querySelector("video")!.muted).toBe(true);
  expect(screen.getByRole("button", { name: "Play video" })).toBeTruthy();
});

test("every kind of dish in the dataset has its own photo", () => {
  // Not an import: the container type-checks this file without the data folder.
  const [dishes] = Object.values(
    import.meta.glob<{ name: string }[]>("../../data/dishes.json", {
      eager: true,
      import: "default",
    }),
  );
  const photos = [...new Set(dishes!.map((dish) => dish.name))].map(dishPhoto);
  expect(photos).not.toContain(undefined);
  expect(new Set(photos).size).toBe(46);
});

test("cards in a row feature different dishes when they can", () => {
  const dish = (id: string, name: string) => ({ ...dosaCorner.top_dishes[0]!, id, name });
  const place = (id: string, ...names: string[]) => ({
    ...{ ...dosaCorner, id, top_dishes: names.map((name) => dish(id + name, name)) },
  });
  const cards = featured([
    place("A", "Dabeli (Large)", "Pav Bhaji"),
    place("B", "Dabeli", "Pav Bhaji (Combo)"),
    place("C", "Dabeli"),
  ]);
  expect(cards.map((card) => card.dishes[0]!.name)).toEqual([
    "Dabeli (Large)",
    "Pav Bhaji (Combo)",
    "Dabeli",
  ]);
  expect(cards[1]!.dishes).toHaveLength(2); // none is lost
});

test("a wrong password shows the server's message", async () => {
  localStorage.clear();
  server.answers["POST /auth/login"] = () =>
    fail(401, "unauthorized", "Wrong email or password.");
  const user = userEvent.setup();
  render(<App />);
  await user.type(screen.getByLabelText("Email"), "a@example.com");
  await user.type(screen.getByLabelText("Password"), "nope");
  await user.click(screen.getByRole("button", { name: "Log in to Genie" }));
  expect((await screen.findByRole("alert")).textContent).toBe("Wrong email or password.");
});

test("saving the profile sends only the preferences", async () => {
  const saved = { city: "Pune", diet: "veg", allergens: [], address: "x", budget: 500 };
  const profile = { ...saved, email: "a@example.com", name: null, lat: 1, lng: 2 };
  server.answers["GET /profile"] = () => Response.json(profile);
  server.answers["PATCH /profile"] = () =>
    Response.json({ ...profile, name: "Asha", allergens: ["peanut"] });
  const user = userEvent.setup();
  render(<App />);
  await user.click(await screen.findByRole("button", { name: "Profile" }));
  await user.click(await screen.findByLabelText("Peanut"));
  expect(screen.getByText("Not saved yet")).toBeTruthy();
  await user.type(screen.getByLabelText("Your name (optional)"), "Asha ");
  await user.click(screen.getByRole("button", { name: "Save changes" }));
  expect(await screen.findByText("Saved")).toBeTruthy();
  expect(sent("/profile")[0]!.body).toEqual({
    ...saved,
    name: "Asha",
    allergens: ["peanut"],
  });
});

const at = (...statuses: OrderStatus[]): Order => ({
  ...order,
  status: statuses.at(-1)!,
  events: statuses.map((status) => ({ status, at: "2026-01-15T14:30:00Z" })),
});
/** A connection the test can push orders into. */
function pushable() {
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({ start: (c) => void (controller = c) });
  return {
    response: () => new Response(body),
    push: (o: Order) =>
      controller.enqueue(new TextEncoder().encode(events({ type: "order", data: o }))),
    drop: () => controller.error(new Error("network")),
  };
}
/** The order line in the chat: there is only ever one for an order. */
const news = () => [...document.querySelectorAll(".update")].map((e) => e.textContent);

test("order updates are pushed into the order card and one line of the chat", async () => {
  server.orders = [order];
  const line = pushable();
  server.answers["GET /orders/o1/events"] = line.response;
  render(<App />);
  await screen.findByText("Your order from Dosa Corner");
  expect(screen.queryByText("Order placed")).toBeNull(); // it was placed before
  expect(news()).toEqual([]); // the order card already says it
  const card = screen.getByRole("region", { name: "Your order from Dosa Corner" });
  const stages = within(card).getAllByRole("listitem");
  expect(new Set(stages.map((s) => s.querySelector("svg")!.innerHTML)).size).toBe(5);
  const reached = () => stages.filter((s) => s.className === "reached").length;
  expect(reached()).toBe(1);
  expect(within(card).getByText("8:35 pm")).toBeTruthy(); // the expected arrival
  line.push(at("PLACED"));
  line.push(at("PLACED", "ACCEPTED"));
  expect(await screen.findByText("Dosa Corner accepted your order.")).toBeTruthy();
  expect(screen.getByRole("heading", { name: /^Hey/ })).toBeTruthy(); // still there
  line.push(at("PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY"));
  await screen.findByText("Your food is on its way.");
  line.push(at("PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"));
  await screen.findByText(/has been delivered/);
  expect(reached()).toBe(5);
  expect(news()).toEqual(["Your food has been delivered. Enjoy!"]);
  expect(within(card).queryByText(/Arrives/)).toBeNull();
});

test("an update that arrives while Genie writes doesn't break the reply", async () => {
  server.orders = [order];
  const line = pushable();
  const chat = pushable();
  server.answers["GET /orders/o1/events"] = line.response;
  server.answers["POST /chat"] = chat.response;
  const user = userEvent.setup();
  render(<App />);
  await say(user, "how long?");
  line.push(at("PLACED", "ACCEPTED"));
  await screen.findByText("Dosa Corner accepted your order.");
  expect(screen.getByText("Genie is thinking")).toBeTruthy();
  chat.drop(); // before any reply: the message goes back in the box
  await screen.findByRole("alert");
  expect(screen.queryByText("Genie is thinking")).toBeNull();
  expect(news()).toEqual(["Dosa Corner accepted your order."]);
});

test("a new chat keeps following an order on its way", async () => {
  server.orders = [order];
  server.history.messages = [{ role: "user", text: "a dosa", tools: [] }];
  const line = pushable();
  server.answers["GET /orders/o1/events"] = line.response;
  const user = userEvent.setup();
  render(<App />);
  await user.click(await screen.findByRole("button", { name: "New chat" }));
  await screen.findByRole("heading", { name: /^Hey/ });
  line.push(at("PLACED", "ACCEPTED"));
  await screen.findByText("Dosa Corner accepted your order.");
  expect(screen.queryByRole("button", { name: "New chat" })).toBeNull();
});

test("tracking carries on after the connection drops", async () => {
  server.orders = [order];
  const first = pushable();
  const second = pushable();
  const lines = [first, second];
  server.answers["GET /orders/o1/events"] = () => lines.shift()!.response();
  server.answers["GET /orders/o1"] = () => Response.json(at("PLACED", "ACCEPTED"));
  render(<App />);
  await screen.findByText("Your order from Dosa Corner");
  first.drop();
  const wait = { timeout: 5000 };
  await screen.findByText("Dosa Corner accepted your order.", {}, wait);
  await waitFor(() => expect(lines).toHaveLength(0));
  second.push(at("PLACED", "ACCEPTED", "PREPARING"));
  await screen.findByText("Your food is being prepared.");
  expect(news()).toEqual(["Your food is being prepared."]);
}, 10_000);

test("offers the usual order only when it can be ordered", async () => {
  const usual = { restaurant, items: [line], total: 200, can_order_now: true };
  server.answers["GET /orders/usual"] = () => Response.json(usual);
  server.answers["POST /chat"] = () => stream(events(done));
  const user = userEvent.setup();
  const { unmount } = render(<App />);
  expect(await screen.findByText("1 × Masala Dosa, ₹200")).toBeTruthy();
  await user.click(screen.getByText("Your usual from Dosa Corner?"));
  expect(sent("/chat")[0]!.body).toEqual({ message: "My usual, please" });
  unmount();
  usual.can_order_now = false;
  render(<App />);
  await screen.findByRole("heading", { name: /^Hey/ });
  expect(screen.queryByText(/Your usual/)).toBeNull();
});

/** A microphone that hears what the test says. */
function fakeSpeech() {
  const said: { text: string; lang: string }[] = [];
  const cancel = vi.fn();
  let mic: any;
  class Mic {
    constructor() {
      mic = this;
    }
    start() {}
    abort() {}
    stop() {
      mic.onend();
    }
  }
  vi.stubGlobal("webkitSpeechRecognition", Mic);
  vi.stubGlobal(
    "SpeechSynthesisUtterance",
    class {
      lang = "";
      constructor(readonly text: string) {}
    },
  );
  vi.stubGlobal("speechSynthesis", {
    cancel,
    speak: (u: { text: string; lang: string }) => said.push({ text: u.text, lang: u.lang }),
  });
  return {
    said,
    cancel,
    lang: () => mic.lang,
    hear: (text: string) => act(() => mic.onresult({ results: [[{ transcript: text }]] })),
    end: () => act(() => mic.onend()),
    fail: (error: string) =>
      act(() => {
        mic.onerror({ error });
        mic.onend();
      }),
  };
}
const answer = (text: string) => () =>
  stream(events({ type: "text", data: { text } }, done));

test("a spoken message is sent and the reply is read aloud", async () => {
  const speech = fakeSpeech();
  server.answers["POST /chat"] = answer("**Masala Dosa** for ₹1,200.\n- Say yes?");
  const user = userEvent.setup();
  render(<App />);
  await screen.findByText("Your cart");
  await user.click(screen.getByRole("button", { name: "Speak" }));
  expect(speech.lang()).toBe("en-IN");
  speech.hear("a masala");
  const box = screen.getByLabelText<HTMLTextAreaElement>("Message to Genie");
  expect(box.value).toBe("a masala");
  expect(sent("/chat")).toHaveLength(0); // not before they finish
  speech.hear("a masala dosa");
  speech.end();
  await waitFor(() => expect(speech.said).toHaveLength(2));
  expect(sent("/chat")[0]!.body).toEqual({ message: "a masala dosa" });
  expect(speech.said.map((s) => s.text)).toEqual([
    "Masala Dosa for 1200 rupees.",
    "Say yes?",
  ]);

  await say(user, "typed"); // typed messages are not answered aloud
  await waitFor(() => expect(sent("/chat")).toHaveLength(2));
  expect(speech.said).toHaveLength(2);
});

test("a spoken yes is an ordinary message, not the Confirm button", async () => {
  const speech = fakeSpeech();
  server.history.preview = preview;
  server.answers["POST /chat"] = answer("Placed");
  const user = userEvent.setup();
  render(<App />);
  await screen.findByText("Check your order");
  await user.click(screen.getByRole("button", { name: "Speak" }));
  speech.hear("yes");
  await user.click(screen.getByRole("button", { name: "Stop and send" }));
  await waitFor(() => expect(sent("/chat")[0]?.body).toEqual({ message: "yes" }));
});

test("speaks Hindi, and reading aloud can be turned off", async () => {
  const speech = fakeSpeech();
  server.answers["POST /chat"] = answer("ठीक है");
  const user = userEvent.setup();
  render(<App />);
  await screen.findByText("Your cart");
  await user.click(screen.getByRole("button", { name: "Speak" }));
  speech.end();
  expect(screen.getByRole("alert").textContent).toContain("didn't hear anything");
  await user.selectOptions(screen.getByLabelText("I speak"), "hi-IN");
  await user.click(screen.getByRole("button", { name: "Speak" }));
  expect(speech.lang()).toBe("hi-IN");
  speech.hear("डोसा");
  speech.end();
  await waitFor(() => expect(speech.said).toEqual([{ text: "ठीक है", lang: "hi-IN" }]));
  await user.click(screen.getByLabelText("Read replies aloud"));
  await user.click(screen.getByRole("button", { name: "Speak" }));
  speech.hear("इडली");
  speech.end();
  await waitFor(() => expect(sent("/chat")).toHaveLength(2));
  await waitFor(() => expect(screen.queryByText("Genie is thinking")).toBeNull());
  expect(speech.said).toHaveLength(1);
});

test("a blocked microphone is explained and typing still works", async () => {
  const speech = fakeSpeech();
  server.answers["POST /chat"] = answer("Hi");
  const user = userEvent.setup();
  render(<App />);
  await screen.findByText("Your cart");
  await user.click(screen.getByRole("button", { name: "Speak" }));
  speech.hear("half a sent");
  speech.fail("not-allowed");
  expect(screen.getByRole("alert").textContent).toContain("microphone is blocked");
  expect(sent("/chat")).toHaveLength(0);
  await say(user, "a dosa");
  await waitFor(() => expect(sent("/chat")).toHaveLength(1));
});

test("there is no microphone button where the browser can't listen", async () => {
  render(<App />);
  await screen.findByText("Your cart");
  expect(screen.queryByRole("button", { name: "Speak" })).toBeNull();
});

test("an empty tier fills the message box, and nothing is sent", async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(await screen.findByRole("button", { name: /Side or bread/ }));
  const box = screen.getByLabelText<HTMLTextAreaElement>("Message to Genie");
  expect(box.value).toBe("Add a side or bread");
  expect(document.activeElement).toBe(box);
  expect(sent("/chat")).toHaveLength(0);
});

test("dishes fill the tiers", async () => {
  server.cart = cart;
  render(<App />);
  expect(await screen.findByText("1 dish")).toBeTruthy();
  expect(document.querySelectorAll("#cart .cuisine")).toHaveLength(1);
  expect(screen.getByText("Masala Dosa")).toBeTruthy();
  expect(screen.queryByRole("button", { name: /Main dish/ })).toBeNull();
  expect(screen.getByRole("button", { name: /Side or bread/ })).toBeTruthy();
});

test("offers only the kinds of food the server says can be ordered", async () => {
  const place = (id: string, cuisine: string, lowest_price: number) => ({
    ...{ ...dosaCorner, id, name: id, cuisine, lowest_price },
  });
  server.restaurants = [
    place("R1", "Biryani", 240),
    place("R2", "South Indian", 90),
    place("R3", "Biryani", 180),
    place("R4", "Something new", 50), // has no photo
  ];
  const user = userEvent.setup();
  render(<App />);
  const list = await screen.findByRole("list", { name: /Kinds of food/ });
  const names = within(list)
    .getAllByRole("button")
    .map((b) => b.textContent);
  expect(names).toEqual(["South Indianfrom ₹90", "Biryanifrom ₹180"]);
  server.answers["POST /chat"] = () => stream(events(done));
  await user.click(within(list).getByRole("button", { name: /Biryani/ }));
  expect(sent("/chat")[0]!.body).toEqual({ message: "Show me biryani places" });
});

test("places are cards, and Add puts a dish in the cart", async () => {
  const user = userEvent.setup();
  render(<App />);
  server.answers["POST /chat"] = () =>
    stream(
      events(
        { type: "restaurants", data: { restaurants: [dosaCorner] } },
        { type: "text", data: { text: "I'd pick this one." } },
        done,
      ),
    );
  await say(user, "show me dosa places");
  const card = await screen.findByRole("region", { name: "Places Genie found" });
  for (const text of [
    "Dosa Corner",
    "18+ min",
    "₹200, 26 min",
    "from ₹90",
    "Contains dairy, tree nuts",
  ])
    expect(within(card).getByText(text)).toBeTruthy();
  expect(within(card).getByText(/4\.4/)).toBeTruthy();

  server.answers["POST /cart/items"] = () => Response.json(cart);
  const add = within(card).getByRole("button", {
    name: "Add Masala Dosa from Dosa Corner",
  });
  await waitFor(() => expect(add).toHaveProperty("disabled", false));
  await user.click(add);
  expect(sent("/cart/items").map((c) => c.body)).toEqual([{ dish_id: "D1" }]);
  // The button becomes a counter, and the tiffin has the dish.
  expect(
    await within(card).findByRole("group", { name: "Quantity of Masala Dosa" }),
  ).toBeTruthy();
  expect(screen.getByText("1 dish")).toBeTruthy();
  expect(sent("/chat")).toHaveLength(1); // nothing was ordered or said
});

describe("an added dish flies to the cart", () => {
  const animate = vi.fn(() => ({}) as Animation);
  let still = false;

  beforeEach(() => {
    still = false;
    animate.mockClear();
    Element.prototype.animate = animate;
    Element.prototype.scrollIntoView = vi.fn();
    vi.stubGlobal("matchMedia", () => ({ matches: still }));
    vi.stubGlobal("CSS", { escape: (text: string) => text });
    server.history.messages = [
      { role: "user", text: "dosa", tools: [] },
      { role: "genie", text: "Here", tools: [], restaurants: [dosaCorner] },
    ];
    server.answers["POST /cart/items"] = () => Response.json(cart);
  });
  afterEach(() => {
    document.querySelectorAll(".flying").forEach((plate) => plate.remove());
    Reflect.deleteProperty(Element.prototype, "animate");
    Reflect.deleteProperty(Element.prototype, "scrollIntoView");
    vi.unstubAllGlobals();
  });

  async function addDosa() {
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole("button", { name: /Add Masala Dosa/ }));
  }
  const flying = () => document.querySelectorAll(".flying");

  test("once the server has accepted it, and is tidied away", async () => {
    await addDosa();
    await waitFor(() => expect(flying()).toHaveLength(1));
    expect(flying()[0]?.getAttribute("aria-hidden")).toBe("true");
    const flight = animate.mock.results[0]?.value as Animation;
    flight.onfinish?.({} as AnimationPlaybackEvent);
    expect(flying()).toHaveLength(0);
  });

  test("but not when the server refuses it", async () => {
    server.answers["POST /cart/items"] = () =>
      fail(409, "restaurant_closed", "It is closed.");
    await addDosa();
    await screen.findByText("It is closed.");
    expect(animate).not.toHaveBeenCalled();
  });

  test("but not for people who asked for less movement", async () => {
    still = true;
    await addDosa();
    await screen.findByText("1 dish");
    expect(animate).not.toHaveBeenCalled();
  });
});

test("adding from another restaurant asks before it replaces the cart", async () => {
  const other = { ...dosaCorner, id: "R2", name: "Idli House" };
  server.cart = { ...cart, restaurant: { id: "R9", name: "Curry Point" }, items: [] };
  server.history.messages = [
    { role: "user", text: "idli", tools: [] },
    { role: "genie", text: "Here", tools: [], restaurants: [other] },
  ];
  server.answers["DELETE /cart"] = () => Response.json(noCart);
  server.answers["POST /cart/items"] = () => Response.json(cart);
  const user = userEvent.setup();
  render(<App />);
  const add = { name: "Add Ghee Idli from Idli House" };
  await user.click(await screen.findByRole("button", add));
  expect(screen.getByText(/Your cart has dishes from Curry Point/)).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Keep my cart" }));
  expect(calls.filter((c) => c.method !== "GET")).toHaveLength(0);

  await user.click(screen.getByRole("button", add));
  await user.click(screen.getByRole("button", { name: "Replace" }));
  await waitFor(() => expect(screen.queryByText(/Your cart has dishes/)).toBeNull());
  const changes = calls
    .filter((c) => c.method !== "GET")
    .map((c) => `${c.method} ${c.path}`);
  expect(changes).toEqual(["DELETE /cart", "POST /cart/items"]);
});

test("a dish the server refuses isn't added", async () => {
  server.history.messages = [
    { role: "user", text: "idli", tools: [] },
    { role: "genie", text: "Here", tools: [], restaurants: [dosaCorner] },
  ];
  server.answers["POST /cart/items"] = () =>
    fail(409, "restaurant_closed", "It is closed now.");
  const user = userEvent.setup();
  render(<App />);
  await user.click(await screen.findByRole("button", { name: /Add Ghee Idli/ }));
  expect((await screen.findByRole("alert")).textContent).toBe("It is closed now.");
  expect(screen.getByText("0 dishes")).toBeTruthy();
});

test("a saved profile changes the kinds of food on offer", async () => {
  server.restaurants = [{ ...dosaCorner, cuisine: "Seafood" }];
  const profile = {
    ...{
      email: null,
      address: "4 FC Road",
      city: "Pune",
      diet: "veg",
      allergens: [],
      budget: null,
    },
  };
  server.answers["GET /profile"] = () => Response.json(profile);
  server.answers["PATCH /profile"] = () => {
    server.restaurants = [];
    return Response.json(profile);
  };
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole("button", { name: /Seafood/ });
  await user.click(screen.getByRole("button", { name: "Profile" }));
  await user.type(await screen.findByLabelText("Your name (optional)"), "Asha");
  await user.click(screen.getByRole("button", { name: /Save/ }));
  await screen.findByText("Saved");
  await user.click(screen.getByRole("button", { name: "Genie chat" }));
  await waitFor(() => expect(screen.queryByRole("button", { name: /Seafood/ })).toBeNull());
  expect(screen.getByText("Dinner for two, not too spicy")).toBeTruthy();
});

test("every kind of food in the dataset has a photo and a drawing", () => {
  const cuisines = [
    ...["South Indian", "North Indian", "Chinese", "Street Food"],
    ...["Healthy", "Seafood", "Biryani", "Desserts"],
  ];
  const drawn = (c: string) => render(<CuisinePicture cuisine={c} />).container.innerHTML;
  expect(new Set(cuisines.map(drawn).filter(Boolean)).size).toBe(8);
  expect(drawn("constructor")).toBe("");
  expect([...FOOD.keys()].sort()).toEqual([...cuisines].sort());
});

test("the status shows when Genie can't be reached", async () => {
  server.answers["GET /cart"] = () => fail(503, "unavailable", "Try later.");
  render(<App />);
  expect(await screen.findByText("Offline")).toBeTruthy();
  expect(screen.queryByText("Genie ready")).toBeNull();
});

test("Forgot password says honestly that it isn't available", async () => {
  localStorage.clear();
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole("button", { name: "Forgot password?" }));
  expect(screen.getByRole("status").textContent).toContain("isn’t available yet");
});

describe("browsing restaurants", () => {
  const ALL = "GET /restaurants?limit=100&include_closed=true";
  const press = (user: ReturnType<typeof userEvent.setup>, name: string | RegExp) =>
    user.click(screen.getByRole("button", { name }));

  beforeEach(() => {
    const noodles = place({
      id: "R2",
      name: "Biryani Express",
      cuisine: "Chinese",
      is_open_now: false,
    });
    server.answers[ALL] = () => Response.json({ restaurants: [place({}), noodles] });
    server.answers[`${ALL}&text=idli`] = () => Response.json({ restaurants: [place({})] });
    server.answers["GET /restaurants/R001/menu"] = () =>
      Response.json({
        dishes: [
          menuDish({}),
          menuDish({ id: "D3", name: "Masala Dosa (Large)", price: 260 }),
          menuDish({
            id: "D4",
            name: "Chettinad Chicken",
            allowed: false,
            blocked_reasons: ["diet:veg", "allergen:tree_nut"],
          }),
        ],
      });
  });

  test("lists them, filters by kind of food and searches", async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText("Your cart");
    await press(user, "Browse restaurants");
    await screen.findByRole("button", { name: /Dosa Corner/ });
    expect(
      screen.getByPlaceholderText("Search dishes or restaurants in Pune"),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: /Biryani Express/ }).textContent).toContain(
      "Closed now",
    );
    expect(screen.queryByRole("button", { name: "Seafood" })).toBeNull(); // none here
    await press(user, "Chinese");
    expect(screen.queryByRole("button", { name: /Dosa Corner/ })).toBeNull();
    await user.type(screen.getByRole("searchbox"), "idli");
    await screen.findByText("Nothing matches"); // no Chinese place has idli
    await press(user, "All");
    await screen.findByRole("button", { name: /Dosa Corner/ });
    expect(calls.filter((c) => c.path.includes("text=")).map((c) => c.path)).toEqual([
      "/restaurants?limit=100&include_closed=true&text=idli",
    ]);
  });

  test("a menu offers what is allowed and explains the rest", async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText("Your cart");
    await press(user, "Browse restaurants");
    await user.click(await screen.findByRole("button", { name: /Dosa Corner/ }));
    const kind = await screen.findByRole("region", { name: "Masala Dosa" });
    expect(kind.querySelectorAll("img")).toHaveLength(1); // one photo for both sizes
    const blocked = screen.getByRole("region", { name: "Not for you" });
    expect(blocked.textContent).toContain("Doesn’t fit a veg diet. Contains tree nuts");
    expect(within(blocked).queryByRole("button")).toBeNull();
    server.answers["POST /cart/items"] = () => Response.json(cart);
    await press(user, "Add Masala Dosa from Dosa Corner");
    await screen.findByText("From Dosa Corner");
    expect(sent("/cart/items")[0]!.body).toEqual({ dish_id: "D1" });
    server.answers["PATCH /cart/items/D1"] = () => fail(409, "conflict", "Too many.");
    await user.click(within(kind).getByRole("button", { name: "One more" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Too many.");
    await press(user, "All restaurants");
    await screen.findByRole("searchbox");
  });

  test("a closed restaurant's dishes can't be added", async () => {
    server.answers["GET /restaurants/R2/menu"] = () =>
      Response.json({ dishes: [menuDish({ name: "Veg Manchurian" })] });
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText("Your cart");
    await press(user, "Browse restaurants");
    await user.click(await screen.findByRole("button", { name: /Biryani Express/ }));
    await screen.findByRole("region", { name: "Veg Manchurian" });
    expect(screen.queryByRole("button", { name: /^Add/ })).toBeNull();
  });

  test("Genie's daily limit is explained and leads here", async () => {
    server.answers["POST /chat"] = () =>
      stream(
        events({ type: "error", data: { code: "daily_limit", message: "No more today." } }),
      );
    const user = userEvent.setup();
    render(<App />);
    await say(user, "mutton");
    await screen.findByText("No more today.");
    await screen.findByText("Daily limit reached");
    await press(user, "Browse restaurants instead");
    await screen.findByRole("searchbox");
  });
});

describe("ordering from the cart, without Genie", () => {
  async function review(user: ReturnType<typeof userEvent.setup>) {
    server.cart = cart;
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Review order" }));
    return screen.findByRole("dialog");
  }

  test("shows the preview and orders only after Confirm", async () => {
    server.answers["POST /orders/preview"] = () => Response.json(preview);
    server.answers["POST /orders"] = () => {
      server.cart = noCart;
      return Response.json(order, { status: 201 });
    };
    const user = userEvent.setup();
    const dialog = await review(user);
    await within(dialog).findByText("12 MG Road");
    expect(sent("/orders")).toHaveLength(0);
    await user.click(within(dialog).getByRole("button", { name: "Confirm order" }));
    await screen.findByText("Your order from Dosa Corner is placed.");
    expect(sent("/orders")[0]!.body).toEqual({
      confirmation_id: "abc",
      confirm_high_value: false,
    });
    expect(sent("/chat")).toHaveLength(0);
    await screen.findByText("Empty for now");
  });

  test("asks twice above ₹2,000", async () => {
    server.answers["POST /orders/preview"] = () =>
      Response.json({ ...preview, total: 2400 });
    server.answers["POST /orders"] = () =>
      sent("/orders").length === 1
        ? fail(409, "high_value_confirmation_required", "Confirm again.")
        : Response.json(order, { status: 201 });
    const user = userEvent.setup();
    const dialog = await review(user);
    await user.click(await within(dialog).findByRole("button", { name: "Confirm order" }));
    await user.click(await within(dialog).findByRole("button", { name: /Yes, order for/ }));
    await screen.findByText("Your order from Dosa Corner is placed.");
    expect(sent("/orders").map((c) => c.body.confirm_high_value)).toEqual([false, true]);
  });

  test("says why the cart can't be ordered", async () => {
    server.answers["POST /orders/preview"] = () =>
      fail(409, "restaurant_closed", "It is closed.");
    const user = userEvent.setup();
    const dialog = await review(user);
    expect((await within(dialog).findByRole("alert")).textContent).toBe("It is closed.");
    expect(within(dialog).queryByRole("button", { name: "Confirm order" })).toBeNull();
  });
});

test("restaurants of the same kind in a city have different logos", () => {
  const [restaurants] = Object.values(
    import.meta.glob<{ id: string; city: string; cuisine: string }[]>(
      "../../data/restaurants.json",
      { eager: true, import: "default" },
    ),
  );
  const logos = restaurants!.map((r) => `${r.city} ${r.cuisine} ${logoColour(r.id)}`);
  expect(new Set(logos).size).toBe(120);
});

test("a new chat starts at the top", async () => {
  server.answers["POST /chat"] = () =>
    stream(events({ type: "text", data: { text: "Hello!" } }));
  server.answers["DELETE /chat"] = () => new Response(null, { status: 204 });
  const user = userEvent.setup();
  render(<App />);
  await say(user, "hi");
  await screen.findByText("Hello!");
  const scrollTo = vi.fn();
  screen.getByRole("log").scrollTo = scrollTo;
  await user.click(screen.getByRole("button", { name: "New chat" }));
  await screen.findByRole("heading", { name: /^Hey/ });
  expect(scrollTo).toHaveBeenLastCalledWith({ top: 0 });
});

test("greets the user by name, with their diet, and leads to the restaurants", async () => {
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole("heading", {
    name: /^Hey Asha Rao, what’s for (breakfast|lunch|snacks|dinner)\?$/,
  });
  expect(screen.getByText("Non-veg")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Browse all restaurants in Pune" }));
  await screen.findByRole("searchbox");
});

test("greets people without a name, or when the profile can't be read", async () => {
  server.answers["GET /profile"] = () => Response.json({ ...asha, name: null });
  render(<App />);
  await screen.findByRole("heading", { name: /^Hey, what’s for/ });
  cleanup();
  server.answers["GET /profile"] = () => fail(500, "internal", "Oops");
  render(<App />);
  await screen.findByRole("heading", { name: /^Hey, what’s for/ });
  expect(screen.queryByText(/Filtered for/)).toBeNull();
});

test("a name is only ever text", async () => {
  server.answers["GET /profile"] = () =>
    Response.json({ ...asha, name: "<img src=x onerror=alert(1)>" });
  render(<App />);
  const heading = await screen.findByRole("heading", { name: /^Hey <img/ });
  expect(heading.querySelector("img")).toBeNull();
});

test.each([
  ["2026-01-15T00:00:00Z", "breakfast"], // 5:30 am in India
  ["2026-01-15T05:30:00Z", "lunch"],
  ["2026-01-15T10:30:00Z", "snacks"],
  ["2026-01-15T13:30:00Z", "dinner"],
  ["2026-01-15T18:30:00Z", "dinner"], // midnight
])("at %s people eat %s", (now, expected) => {
  expect(meal(new Date(now))).toBe(expected);
});

describe("the profile page", () => {
  const openProfile = async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Profile" }));
    await screen.findByRole("heading", { name: "Asha Rao" });
    return user;
  };
  const press = (user: Awaited<ReturnType<typeof openProfile>>, name: string | RegExp) =>
    user.click(screen.getByRole("button", { name }));
  const openOrders = async () => {
    const user = await openProfile();
    await press(user, "Your orders");
    return user;
  };
  const list =
    (total: number, ...orders: Order[]) =>
    () =>
      Response.json({ total, orders });
  const FIRST_PAGE = "GET /orders?limit=10&offset=0";
  const delivered: Order = { ...at("PLACED", "DELIVERED"), id: "o2", can_cancel: false };

  test("Save only works once something has changed", async () => {
    const user = await openProfile();
    expect(screen.getByText("AR")).toBeTruthy(); // initials
    const save = screen.getByRole<HTMLButtonElement>("button", { name: "Save changes" });
    expect(save.disabled).toBe(true);
    await user.click(screen.getByLabelText("Soy"));
    expect(save.disabled).toBe(false);
    await user.click(screen.getByLabelText("Soy"));
    expect(save.disabled).toBe(true);
  });

  test("leaving with unsaved changes asks first", async () => {
    const user = await openProfile();
    await user.click(screen.getByLabelText("Soy"));
    for (const away of ["Genie chat", "Your orders", "Log out"]) {
      await press(user, away);
      expect(screen.getByText("Leave without saving?")).toBeTruthy();
      await press(user, "Keep editing");
      expect(screen.getByLabelText<HTMLInputElement>("Soy").checked).toBe(true);
    }
    await press(user, "Genie chat");
    await press(user, "Leave");
    expect(screen.queryByRole("heading", { name: "Asha Rao" })).toBeNull();
    await press(user, "Profile"); // nothing was kept or sent
    expect((await screen.findByLabelText<HTMLInputElement>("Soy")).checked).toBe(false);
    expect(sent("/profile")).toEqual([]);
  });

  test("a refused change is explained and kept", async () => {
    server.answers["PATCH /profile"] = () => fail(422, "invalid_input", "Too long.");
    const user = await openProfile();
    await user.click(screen.getByLabelText("Soy"));
    await press(user, "Save changes");
    expect((await screen.findByRole("alert")).textContent).toBe("Too long.");
    expect(screen.getByLabelText<HTMLInputElement>("Soy").checked).toBe(true);
  });

  test("lists orders in pages, with details", async () => {
    server.answers[FIRST_PAGE] = list(2, delivered);
    server.answers["GET /orders?limit=10&offset=1"] = list(2, delivered, {
      ...delivered,
      id: "o3",
      restaurant_name: "Idli House",
    });
    const user = await openOrders();
    await screen.findByRole("heading", { name: "Dosa Corner" });
    expect(screen.queryByText("12 MG Road")).toBeNull();
    await press(user, "See details");
    expect(screen.getByText("12 MG Road")).toBeTruthy();
    await press(user, "Show more");
    await screen.findByRole("heading", { name: "Idli House" });
    expect(screen.getAllByRole("heading", { name: "Dosa Corner" })).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();
  });

  test("says so when there are no orders, or they can't be read", async () => {
    server.answers[FIRST_PAGE] = () => fail(500, "internal", "Oops");
    const user = await openOrders();
    await screen.findByText(/couldn’t be read/);
    server.answers[FIRST_PAGE] = list(0);
    await press(user, "Try again");
    expect(await screen.findByText("No orders yet")).toBeTruthy();
  });

  test("Order again fills the cart, shows today's price and orders nothing", async () => {
    server.answers[FIRST_PAGE] = list(1, { ...delivered, total: 180 });
    server.answers["POST /orders/o2/again"] = () => Response.json(cart);
    const user = await openOrders();
    await user.click(await screen.findByRole("button", { name: /^Order again/ }));
    expect(await screen.findByText(/Today it costs ₹200, then it was ₹180/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Review order" })).toBeTruthy();
    expect(sent("/orders/o2/again")[0]!.body).toEqual({ replace_cart: false });
    expect(sent("/orders")).toEqual([]);
  });

  test("Order again asks before it replaces a cart", async () => {
    server.cart = { ...cart, restaurant: { ...restaurant, name: "Wok Box" } };
    server.answers[FIRST_PAGE] = list(1, delivered);
    server.answers["POST /orders/o2/again"] = () =>
      sent("/orders/o2/again").at(-1)!.body.replace_cart
        ? Response.json(cart)
        : fail(409, "cart_not_empty", "Your cart has dishes from Wok Box.");
    const user = await openOrders();
    await user.click(await screen.findByRole("button", { name: /^Order again/ }));
    await screen.findByText(/dishes from Wok Box/);
    await press(user, "Keep my cart");
    expect(sent("/orders/o2/again")).toHaveLength(1);
    await press(user, /^Order again/);
    await user.click(await screen.findByRole("button", { name: "Replace" }));
    expect(await screen.findByText(/In your cart for ₹200/)).toBeTruthy();
  });

  test("Order again says which dish no longer fits", async () => {
    server.answers[FIRST_PAGE] = list(1, delivered);
    server.answers["POST /orders/o2/again"] = () =>
      fail(409, "dish_blocked", "D1", { dish_id: "D1", reasons: ["allergen:soy"] });
    const user = await openOrders();
    await user.click(await screen.findByRole("button", { name: /^Order again/ }));
    const why = await screen.findByText(/Masala Dosa no longer fits your profile/);
    expect(why.textContent).toContain("Contains soy.");
  });

  test("cancelling an older order leaves the followed one alone", async () => {
    server.orders = [order];
    const older = { ...order, id: "o9", restaurant_name: "Idli House" };
    server.answers[FIRST_PAGE] = list(2, order, older);
    server.answers["POST /orders/o9/cancel"] = () =>
      Response.json({ ...older, status: "CANCELLED", can_cancel: false });
    const user = await openOrders();
    const row = (await screen.findByRole("heading", { name: "Idli House" })).closest("li")!;
    await user.click(within(row).getByRole("button", { name: "Cancel order" }));
    expect(await within(row).findByText("Cancelled")).toBeTruthy();
    expect(screen.getByText("Your order from Dosa Corner")).toBeTruthy();
    expect(news()).toEqual([]);
  });
});

test("dates are shown as in India", () => {
  const now = new Date("2026-01-15T20:00:00Z"); // 1:30 am on the 16th
  expect(dayOf("2026-01-15T19:00:00Z", now)).toBe("Today");
  expect(dayOf("2026-01-15T14:30:00Z", now)).toBe("Yesterday");
  expect(dayOf("2026-01-10T14:30:00Z", now)).toMatch(/10 Jan/);
  expect(dayOf("2025-12-31T14:30:00Z", now)).toMatch(/2025/);
});
