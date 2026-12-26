import { Fragment, type KeyboardEvent, useEffect, useRef, useState } from "react";

import { cravings } from "../food";
import { formatReply, listed, meal, rupees } from "../format";
import { type Entry, replyIndex, type State, type Step, type useSession } from "../session";
import { LANGUAGES, type Language, useVoice } from "../voice";
import { DIETS } from "../types";
import { Icon, type IconName, LogoTile } from "./Icon";
import { LiveOrder } from "./OrderCard";
import { PreviewCard } from "./PreviewCard";
import { RestaurantCards } from "./RestaurantCards";

const IDEAS: { icon: IconName; text: string }[] = [
  { icon: "bolt", text: "Something spicy under ₹300 that gets here fast" },
  { icon: "group", text: "Dinner for two, not too spicy" },
  { icon: "leaf", text: "Aaj kuch halka khana hai" },
  { icon: "star", text: "A dosa from a well-rated place" },
];

/** Problems with Genie, not with the shop. */
const GENIE_AWAY = new Set<string | undefined>([
  "daily_limit",
  "unavailable",
  "too_many_requests",
]);

interface Props {
  state: State;
  actions: ReturnType<typeof useSession>["actions"];
  /** A request from elsewhere on the page, to put in the message box. */
  ask: { text: string } | null;
  onBrowse: () => void;
}

export function Chat({ state, actions, ask, onBrowse }: Props) {
  const { entries, busy, loaded, preview, usual, profile } = state;
  const foods = cravings(state.restaurants);
  const [draft, setDraft] = useState("");
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const following = useRef(true); // false once the user scrolls up to read
  // On the welcome screen it goes first, where it can be seen.
  const liveOrders = entries.map(
    (e) =>
      e.kind === "order" && (
        <LiveOrder
          key={e.order.id}
          order={e.order.id === state.order?.id ? state.order : e.order}
        />
      ),
  );
  const welcome = loaded && entries.every((e) => e.kind === "order");

  useEffect(() => {
    if (!ask) return;
    setDraft(ask.text);
    input.current?.focus();
  }, [ask]);

  const voice = useVoice((text) => void say(text, true));
  const answerAloud = useRef(false); // the last message was spoken

  useEffect(() => {
    if (busy || !answerAloud.current) return;
    answerAloud.current = false;
    const reply = entries[replyIndex(entries)];
    if (reply?.kind === "genie") voice.speak(reply.text);
  }, [busy, entries, voice]);

  useEffect(() => {
    if (following.current && !welcome)
      log.current?.scrollTo?.({ top: log.current.scrollHeight });
  }, [entries, preview, busy, welcome]);

  // A cleared chat starts at the top again.
  useEffect(() => {
    if (welcome) log.current?.scrollTo?.({ top: 0 });
  }, [welcome]);

  // Stay at the newest message when a phone keyboard opens or the cart view closes.
  useEffect(() => {
    const element = log.current;
    if (welcome || !element || !("ResizeObserver" in window)) return;
    const observer = new ResizeObserver(() => {
      if (following.current) element.scrollTo({ top: element.scrollHeight });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [welcome]);

  async function say(message: string, aloud = false) {
    if (!message.trim() || busy) return;
    following.current = true;
    voice.quiet();
    setDraft("");
    if (!aloud) input.current?.focus(); // would open the keyboard on a phone
    // If it never reached Genie, give the words back, unless something new was typed.
    const sending = actions.say(message.trim());
    answerAloud.current = aloud;
    if (await sending) return;
    answerAloud.current = false;
    setDraft((now) => now || message);
  }

  function onKeyDown(event: KeyboardEvent) {
    // While typing Hindi, Enter picks a word instead of sending.
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    if (!voice.listening) void say(draft);
  }

  return (
    <main className="chat">
      <div
        ref={log}
        className="log"
        role="log"
        aria-label="Chat with Genie"
        aria-busy={busy}
        tabIndex={0}
        onScroll={({ currentTarget: el }) => {
          following.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
      >
        <div className="log-inner">
          {welcome && liveOrders}
          {welcome && (
            <section className="welcome">
              <LogoTile />
              <h2>
                Hey{profile?.name && ` ${profile.name}`}, what’s for {meal(new Date())}?
              </h2>
              <p>
                {voice.supported ? "Type or speak" : "Type"} in English or Hinglish.
                {profile && (
                  <>
                    {" "}
                    Filtered for <strong>{DIETS[profile.diet]}</strong>.
                  </>
                )}
              </p>
              {foods.length > 0 && (
                <ul className="cravings" aria-label="Kinds of food you can order now">
                  {foods.map(({ cuisine, photo, request, from }, i) => (
                    <li key={cuisine} style={{ animationDelay: `${i * 80}ms` }}>
                      <button onClick={() => say(request)}>
                        <img src={photo} width={320} height={320} alt="" />
                        <strong>{cuisine}</strong>
                        <small>from {rupees(from)}</small>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <ul className="ideas">
                {usual?.restaurant && usual.can_order_now && (
                  <li className="usual">
                    <button onClick={() => say("My usual, please")}>
                      <Icon name="clock" size={20} />
                      <span>
                        <strong>Your usual from {usual.restaurant.name}?</strong>
                        <small>
                          {listed(usual.items)}, {rupees(usual.total)}
                        </small>
                      </span>
                    </button>
                  </li>
                )}
                {IDEAS.map(({ icon, text }) => (
                  <li key={text}>
                    <button onClick={() => say(text)}>
                      <Icon name={icon} size={20} />
                      {text}
                    </button>
                  </li>
                ))}
              </ul>
              <button className="button-link browse-all" onClick={onBrowse}>
                Browse all restaurants{profile && ` in ${profile.city}`}
                <Icon name="arrow" size={20} />
              </button>
            </section>
          )}
          {entries.map((entry, i) => (
            <Fragment key={keyOf(entries, i)}>
              {!welcome && liveOrders[i]}
              <Message entry={entry} writing={busy && i === replyIndex(entries)} />
              {entry.kind === "notice" && GENIE_AWAY.has(entry.code) && (
                <button className="button-link" onClick={onBrowse}>
                  Browse restaurants instead
                </button>
              )}
              {entry.kind === "genie" && !!entry.restaurants?.length && (
                <RestaurantCards
                  restaurants={entry.restaurants}
                  cart={state.cart}
                  disabled={busy}
                  actions={actions}
                />
              )}
            </Fragment>
          ))}
          {preview && !busy && (
            <PreviewCard
              key={preview.confirmation_id}
              preview={preview}
              askedAgain={state.askedAgain}
              onConfirm={() => {
                following.current = true;
                void actions.confirm(preview.confirmation_id);
              }}
              onCancel={actions.dismissPreview}
            />
          )}
          {!loaded && entries.length > 0 && (
            <button className="button-primary" onClick={actions.load}>
              Try again
            </button>
          )}
        </div>
      </div>
      <form
        className="composer"
        onSubmit={(event) => {
          event.preventDefault();
          if (!voice.listening) void say(draft);
        }}
      >
        <div className="composer-bar">
          <textarea
            ref={input}
            rows={1}
            maxLength={1000}
            aria-label="Message to Genie"
            placeholder={voice.listening ? "Listening" : "Message Genie"}
            readOnly={voice.listening}
            value={voice.listening ? voice.heard : draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKeyDown}
          />
          {voice.supported && (
            <button
              type="button"
              className="mic"
              aria-label={voice.listening ? "Stop and send" : "Speak"}
              aria-pressed={voice.listening}
              disabled={busy || !loaded}
              onClick={voice.listening ? voice.finish : voice.listen}
            >
              <Icon name="mic" />
            </button>
          )}
          <button
            className="button-primary"
            disabled={busy || !loaded || voice.listening || !draft.trim()}
          >
            <Icon name="send" size={22} /> Send
          </button>
        </div>
        {voice.used && (
          <div className="voice">
            {voice.problem && <p role="alert">{voice.problem}</p>}
            <label>
              I speak{" "}
              <select
                value={voice.language}
                disabled={voice.listening}
                onChange={(e) => voice.setLanguage(e.target.value as Language)}
              >
                {Object.entries(LANGUAGES).map(([code, name]) => (
                  <option key={code} value={code}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <input
                type="checkbox"
                checked={!voice.muted}
                onChange={(e) => voice.mute(!e.target.checked)}
              />{" "}
              Read replies aloud
            </label>
            <small>
              Your browser may send your speech to its maker to turn it into text.
            </small>
          </div>
        )}
      </form>
    </main>
  );
}

/** Order cards move, so they don't count: the other messages keep their place. */
function keyOf(entries: Entry[], index: number): string | number {
  const entry = entries[index]!;
  if (entry.kind === "order") return entry.order.id;
  return entries.slice(0, index).filter((e) => e.kind !== "order").length;
}

function Message({ entry, writing }: { entry: Entry; writing: boolean }) {
  if (entry.kind === "user") return <p className="said">{entry.text}</p>;
  if (entry.kind === "order") return null;
  if (entry.kind === "notice") {
    return (
      <p className="notice" role="alert">
        {entry.text}
      </p>
    );
  }
  const waiting = writing && !entry.text && !entry.steps.some((s) => s.state === "running");
  return (
    <div className="reply">
      {entry.steps.length > 0 && <Steps steps={entry.steps} />}
      {entry.text && <p>{formatReply(entry.text)}</p>}
      {waiting && <p className="thinking">Genie is thinking</p>}
    </div>
  );
}

const STATE_TEXT = { running: "In progress: ", ok: "", failed: "Not done: " };

function Steps({ steps }: { steps: Step[] }) {
  return (
    <ul className="steps" aria-label="What Genie did">
      {steps.map((step) => (
        <li key={step.id} className={`step step-${step.state}`}>
          <span className="visually-hidden">{STATE_TEXT[step.state]}</span>
          {step.text}
        </li>
      ))}
    </ul>
  );
}
