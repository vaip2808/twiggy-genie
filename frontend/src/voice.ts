// Speaking and listening with the browser's own speech features.
import { useCallback, useEffect, useRef, useState } from "react";

export const LANGUAGES = { "en-IN": "English", "hi-IN": "हिन्दी" };
export type Language = keyof typeof LANGUAGES;

// Not in TypeScript's library yet, so only the parts used here.
interface Recognition {
  lang: string;
  interimResults: boolean;
  onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onerror: (event: { error: string }) => void;
  onend: () => void;
  start(): void;
  stop(): void;
  abort(): void;
}
type Browser = Record<
  "SpeechRecognition" | "webkitSpeechRecognition",
  (new () => Recognition) | undefined
>;
const recognition = () => {
  const browser = window as unknown as Browser;
  return browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
};

const PROBLEMS: Record<string, string> = {
  "not-allowed": "The microphone is blocked. Allow it in your browser, or type instead.",
  "audio-capture": "No microphone was found. You can type instead.",
  "no-speech": "I didn't hear anything. Tap the microphone and try again.",
};
const OTHER_PROBLEM = "Voice isn't working in this browser right now. You can type instead.";

const MUTED = "twiggy-voice-muted";

/** What to say for a reply: no formatting marks, and prices in words. */
export function spoken(text: string): string[] {
  return text
    .replaceAll("**", "")
    .replace(/₹\s?([\d,]+)/g, (_, amount: string) => `${amount.replaceAll(",", "")} rupees`)
    .split("\n")
    .map((line) => line.replace(/^\s*[-*•] +/, "").trim())
    .filter(Boolean);
}

export function useVoice(onHeard: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [used, setUsed] = useState(false);
  const [heard, setHeard] = useState("");
  const [problem, setProblem] = useState("");
  const [muted, setMuted] = useState(() => localStorage.getItem(MUTED) === "yes");
  const [language, setLanguage] = useState<Language>(
    navigator.language.startsWith("hi") ? "hi-IN" : "en-IN",
  );
  const active = useRef<Recognition | null>(null);
  const callback = useRef(onHeard);
  useEffect(() => {
    callback.current = onHeard;
  });

  const quiet = useCallback(() => window.speechSynthesis?.cancel(), []);

  useEffect(
    () => () => {
      active.current?.abort();
      active.current = null;
      quiet();
    },
    [quiet],
  );

  const listen = () => {
    const Recognizer = recognition();
    if (!Recognizer || active.current) return;
    quiet(); // or it would hear Genie
    const session = new Recognizer();
    let text = "";
    let failed = false;
    session.lang = language;
    session.interimResults = true;
    session.onresult = ({ results }) => {
      text = Array.from(results, (r) => r[0]?.transcript ?? "").join("");
      setHeard(text);
    };
    session.onerror = ({ error }) => {
      failed = true;
      if (active.current === session) setProblem(PROBLEMS[error] ?? OTHER_PROBLEM);
    };
    session.onend = () => {
      if (active.current !== session) return; // the page was closed
      active.current = null;
      setListening(false);
      if (!failed && text.trim()) callback.current(text.trim());
      else if (!failed) setProblem(PROBLEMS["no-speech"]!);
    };
    setUsed(true);
    setHeard("");
    setProblem("");
    try {
      session.start();
    } catch {
      setProblem(OTHER_PROBLEM);
      return;
    }
    active.current = session;
    setListening(true);
  };

  const speak = (reply: string) => {
    if (muted || !window.speechSynthesis) return;
    quiet();
    const lang = /[\u0900-\u097F]/.test(reply) ? "hi-IN" : "en-IN";
    // One piece per line, because some browsers cut long speech short.
    for (const line of spoken(reply)) {
      const piece = new SpeechSynthesisUtterance(line);
      piece.lang = lang;
      window.speechSynthesis.speak(piece);
    }
  };

  const mute = (off: boolean) => {
    if (off) quiet();
    localStorage.setItem(MUTED, off ? "yes" : "no");
    setMuted(off);
  };

  return {
    supported: recognition() !== undefined,
    listening,
    used,
    heard,
    problem,
    language,
    setLanguage,
    muted,
    mute,
    listen,
    finish: () => active.current?.stop(),
    speak,
    quiet,
  };
}
