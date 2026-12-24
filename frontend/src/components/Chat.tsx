import { type KeyboardEvent, useEffect, useRef, useState } from "react";

import { formatReply } from "../format";
import { type Entry, replyIndex, type State, type Step, type useSession } from "../session";
import { LANGUAGES, type Language, useVoice } from "../voice";
import { PreviewCard } from "./PreviewCard";

const IDEAS = [
  "Something spicy under ₹300 that gets here fast",
  "Dinner for two, not too spicy",
  "Aaj kuch halka khana hai",
  "A dosa from a well-rated place",
];

interface Props {
  state: State;
  actions: ReturnType<typeof useSession>["actions"];
}

export function Chat({ state, actions }: Props) {
  const { entries, busy, loaded, preview, usual } = state;
  const [draft, setDraft] = useState("");
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const following = useRef(true); // false once the user scrolls up to read

  const voice = useVoice((text) => void say(text, true));
  const answerAloud = useRef(false); // the last message was spoken

  useEffect(() => {
    if (busy || !answerAloud.current) return;
    answerAloud.current = false;
    const reply = entries[replyIndex(entries)];
    if (reply) voice.speak(reply.text);
  }, [busy, entries, voice]);

  useEffect(() => {
    if (following.current) log.current?.scrollTo?.({ top: log.current.scrollHeight });
  }, [entries, preview, busy]);

  // Stay at the newest message when a phone keyboard opens or the cart view closes.
  useEffect(() => {
    const element = log.current;
    if (!element || !("ResizeObserver" in window)) return;
    const observer = new ResizeObserver(() => {
      if (following.current) element.scrollTo({ top: element.scrollHeight });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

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
          {loaded && entries.every((e) => e.kind === "update") && (
            <section className="welcome">
              <h2>What do you feel like eating?</h2>
              <p>Tell Genie a dish, a mood, a budget or how soon you need it.</p>
              <ul>
                {usual?.restaurant && usual.can_order_now && (
                  <li>
                    <button onClick={() => say("My usual, please")}>
                      Your usual from {usual.restaurant.name}?
                    </button>
                  </li>
                )}
                {IDEAS.map((idea) => (
                  <li key={idea}>
                    <button onClick={() => say(idea)}>{idea}</button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {entries.map((entry, i) => (
            <Message key={i} entry={entry} writing={busy && i === replyIndex(entries)} />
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
            <MicIcon />
          </button>
        )}
        <button
          className="button-primary"
          disabled={busy || !loaded || voice.listening || !draft.trim()}
        >
          Send
        </button>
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
            <small>Your browser may send your speech to its maker to turn it into text.</small>
          </div>
        )}
      </form>
    </main>
  );
}

function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
      <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" />
      <path
        d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function Message({ entry, writing }: { entry: Entry; writing: boolean }) {
  if (entry.kind === "user") return <p className="said">{entry.text}</p>;
  if (entry.kind === "update") return <p className="update">{entry.text}</p>;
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
