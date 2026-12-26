# Architecture

Twiggy Genie has three parts: a commerce API, an MCP server, and Genie, a web agent. They
run as one FastAPI app with one Postgres database.

```mermaid
flowchart LR
    web[Web app<br/>React] -->|/api| rest[REST routes]
    web -->|/api/chat, streamed| genie[Genie]
    clients[Claude, Cursor,<br/>MCP Inspector] -->|/mcp + bearer token| mcp[MCP server]
    genie <-->|messages and tool calls| gemini[Gemini]
    genie -->|same MCP tools,<br/>as the signed-in user| mcp
    rest --> services[Service layer<br/>all business rules]
    mcp --> services
    services --> db[(Postgres)]
```

| Folder | Job |
|---|---|
| `backend/app/services` | Every rule: diet, allergens, opening hours, carts, confirmations, orders, limits |
| `backend/app/api` | Thin REST routes |
| `backend/app/mcp` | Thin MCP tools |
| `backend/app/agent` | Genie: prompt, model client, tool loop, checks on consent and replies |
| `backend/evals` | Runs and scores the sample intents |
| `frontend/src` | Chat, cart, preview and order tracking |

**One service layer.** REST and MCP call the same functions, so a rule can't hold in one and
be missing in the other. Genie has no private shortcut: it is an MCP client like any other.

## One order, step by step

1. "Something spicy under ₹300" goes to `/api/chat`. Genie sends Gemini the chat, the user's
   city, diet, allergens and budget, and the tool list.
2. Gemini asks for tools: search, add to cart, preview. Genie runs them over MCP with the
   user's token and streams each step to the browser.
3. `preview_order` stores what the user would agree to (dishes, prices, total, address, ETA)
   under a random confirmation id that lasts 10 minutes.
4. The user says yes. Code checks that it is a clear yes, and only then does `place_order`
   run with that id.

## Why the confirmation id lives in code

A prompt is a request, and a model can ignore it, misread it or be talked out of it. So the
model isn't trusted with the decision:

- **The server** refuses `place_order` without an id that is this user's, unused, unexpired
  and from the latest preview. Changing the cart or profile cancels it. Everything is
  checked again when ordering, and must still equal the preview. This protects orders from
  any MCP client, not only Genie.
- **Genie** never shows the id to the model, and removes the arguments from the model's
  version of `place_order`. The model can't invent an id or claim a second yes.
- **Consent** is read by code from the user's own message (`agent/consent.py`). Every word
  must belong to a plain yes, so "yes, but make it two" doesn't count. One yes allows one
  attempt.
- **Above ₹2,000**, the server always refuses the first attempt, even if the client claims
  that the user already confirmed twice.

An outside client could still call `place_order` without asking its user. The server can't
see that conversation. It guarantees that a preview of exactly this order came first, and
the tool descriptions and the preview itself tell the client to stop and ask. A plain model
did skip that step until we said so [more firmly](README.md#another-assistant-on-the-mcp-server).
We didn't add a forced delay between preview and order: it would slow down honest clients, and
a client that ignores its user could simply wait.

## How Genie decides to ask or act

The model decides, following one rule in the prompt: if the message gives something to go on
(a dish, cuisine, price, taste or diet), act all the way to a preview. If it gives nothing
("something nice"), or refers to something missing ("make it two" with an empty cart), ask one
short question.

Acting early is safe because a preview costs nothing and can be changed. The one step that
matters, placing the order, isn't left to the model. A turn is also limited to 10 tool calls.

Dishes can also be added with buttons, which the chat doesn't show. So when Genie adds a dish
that was already in the cart, in any size, code holds the first attempt back and tells the
model what is there. "For two" then means two in total, and "one more" still adds one. The
earlier preview is cancelled, so an old yes can't order the wrong amount.

## Untrusted restaurant data

Some restaurant descriptions contain hidden instructions. We don't try to detect them.
Descriptions are stored, but no API or MCP response has a field for them, so they never
reach a model. The delivery address comes only from the profile, and no tool can change it.

## Private notes

Told to write only for the user, Gemini still sometimes shows its reasoning, or quotes its
instructions. `agent/private.py` checks each whole reply before it is shown: ten words in a row
from the rules, or talk about "the user", means private notes. They hold no secrets, because
the model never gets any, but they confuse people. The check only knows English notes.

## Data model

```mermaid
erDiagram
    users ||--o{ auth_tokens : "logs in with"
    users ||--o| carts : has
    users ||--o{ confirmations : previews
    users ||--o{ orders : places
    users ||--o| chats : has
    chats ||--o{ chat_messages : contains
    restaurants ||--o{ dishes : sells
    restaurants ||--o{ carts : "is used by"
    restaurants ||--o{ orders : receives
    carts ||--o{ cart_items : contains
    dishes ||--o{ cart_items : "is in"
    confirmations ||--o| orders : "allows one"
    orders ||--o{ order_items : contains
    dishes ||--o{ order_items : "was ordered as"
    orders ||--o{ order_events : "has timeline"
```

| Table | What matters |
|---|---|
| `users` | Profile: diet, allergens, city, address, budget. Test-token users have no email or password |
| `auth_tokens` | Only a hash of each token, with its expiry |
| `restaurants`, `dishes` | The dataset, with its original ids |
| `carts`, `cart_items` | One cart per user, from one restaurant |
| `confirmations` | A copy of what was previewed, its expiry, and whether it was used or cancelled |
| `orders`, `order_items` | Copies of names, prices and address, so later changes don't alter an order. One order per confirmation, enforced by the database |
| `order_events` | The time of each status |
| `chats`, `chat_messages` | One conversation per user, and the preview waiting for a yes |
| `rate_limits` | Request counts. Belongs to no other table |

- Every cart, order, confirmation and chat belongs to one user, who is always taken from the
  bearer token, never from an argument. Another user's order looks like it doesn't exist.
- Passwords are hashed with Argon2. Tokens expire.
- Each change to a cart, profile or order first locks the user's row, so two requests at
  once can't order twice.
- The database also checks its own values, such as cities, allergens and quantities.
- The usual order is worked out from past orders each time, so there is no separate record of
  a user's tastes to keep correct or to delete.
- Order status is worked out from the time since the order was placed, so no background job
  is needed and a restart loses nothing.

## Live tracking

`/api/orders/{id}/events` stays open and sends each new status. The server looks at the order
every 2 seconds, and checks the user's token each time, so logging out ends the stream. The
page asks again and reconnects if the connection drops, which happens whenever the free host
restarts. Updates are shown in the chat but aren't stored in it or sent to Gemini.

## Voice

The browser turns speech into text and text into speech, so the server never receives audio.
A spoken message is sent like a typed one, which means that a spoken yes can't skip a rule.

## One eval failure, and what changed

**Request:** "egg fried rice please", from a user allergic to egg. Genie correctly refused,
then offered "chicken fried rice", which nobody in the city sells.

**First fix, in the prompt:** only name dishes that a search returned. In the next run it
invented dishes in five conversations instead of three.

**Why:** the search returned nothing, so Genie had nothing real to offer.

**Second fix, in code:** when nothing matches, search returns up to three similar dishes that
are safe and can be ordered now. In the next full run it invented none for these requests,
and offered Schezwan Fried Rice instead.

**Third fix, in code:** it still made up food in other chats, such as "a veg biryani" where
nobody sells biryani. So `agent/offers.py` compares each suggestion made after an empty
search, or without one, with what the tools returned. The [README](README.md#evals) lists
every failure, including one that is still open.

## Deployment

One Docker container serves the site, `/api` and `/mcp` from one address, so the browser
needs no cross-origin rules. It is stateless: chats, carts and rate limits are in Postgres.

- `/mcp` only answers on known hostnames, which blocks DNS rebinding.
- Rate limits use the visitor address set by the host's proxy.
- Daily chat limits protect the free Gemini quota. MCP clients bring their own model, so
  they keep working when it runs out.

## Trade-offs

| Choice | What we gain | What it costs |
|---|---|---|
| Genie calls tools over MCP, like an outside client | One set of tools and rules | An extra HTTP call for each tool |
| One app and container for the site, API and MCP | Simple and free to host | The parts can't grow separately |
| Free Gemini model | No cost | A daily limit, and weaker answers, so code has to check them |
| Each reply is checked whole before it is sent | No invented dishes or private notes | The words appear a little later |
| Order status worked out from the clock | No background job, and restarts lose nothing | Only fits a simulator. A real kitchen would send updates |
| Tracking reads the database every 2 seconds | Works on any host, with no extra service | Wouldn't suit thousands of open pages |
| Descriptions are never sent to a model | Hidden instructions can't reach it | Genie can't use the harmless descriptions either |
| No forced wait between preview and order | Honest clients stay fast | We can't prove that an outside client asked its user |

## Known limits

- The free host sleeps when unused, so the first visit can take about a minute.
- Distances are straight lines, and totals have no fees or taxes, because the dataset has
  neither.
- The web app keeps its token in the browser's local storage. A script injected into the
  page could read it, so the app never renders chat or restaurant text as HTML.
- Each open tracking stream reads the database every 2 seconds. Many at once would need a
  shared notification instead.
- There is no password reset or email verification.
