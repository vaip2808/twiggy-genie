import { type FormEvent, useEffect, useRef, useState } from "react";

import { ApiError, signup } from "../api";
import { dishPhoto } from "../dishes";
import type { Diet, Preferences } from "../types";
import { PasswordField } from "./PasswordField";
import {
  AllergyFields,
  DeliveryFields,
  DietField,
  NameField,
  NO_PREFERENCES,
} from "./PreferenceFields";

const STEPS = [
  { name: "Your login", title: "Create your account", hint: "First, how you’ll log in." },
  {
    name: "Your food",
    title: "What do you eat?",
    hint: "Genie only adds dishes that fit what you tell us here.",
  },
  {
    name: "Delivery",
    title: "Where should it go?",
    hint: "Genie looks for restaurants in your city.",
  },
];

/** Every photo is of food that people on that diet can eat. */
const DIET_CARDS: Record<Diet, { photo?: string; about: string }> = {
  veg: { photo: dishPhoto("Veg Thali"), about: "No egg, meat or fish" },
  jain: { photo: dishPhoto("Lemon Rice"), about: "Only Jain-friendly dishes" },
  eggetarian: { photo: dishPhoto("Egg Biryani"), about: "Veg, plus egg" },
  nonveg: { photo: dishPhoto("Butter Chicken"), about: "Everything" },
};

interface Props {
  email: string;
  onEmail: (email: string) => void;
  onSignIn: (token: string) => void;
}

/** Three short steps. The account is only created at the end of the last one. */
export function SignUp({ email, onEmail, onSignIn }: Props) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [preferences, setPreferences] = useState<Preferences>(NO_PREFERENCES);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { title, hint } = STEPS[step]!;
  const isLast = step === STEPS.length - 1;

  // Keyboard and screen reader users start each step at its heading.
  const heading = useRef<HTMLHeadingElement>(null);
  const shown = useRef(step);
  useEffect(() => {
    if (shown.current !== step) heading.current?.focus();
    shown.current = step;
  }, [step]);

  async function next(event: FormEvent) {
    event.preventDefault(); // the browser has checked the fields of this step
    setError("");
    if (!isLast) return setStep(step + 1);
    setBusy(true);
    try {
      onSignIn(
        (await signup({ name: name.trim(), email, password, ...preferences })).token,
      );
    } catch (problem) {
      if (!(problem instanceof ApiError)) throw problem;
      setError(problem.message);
      setBusy(false);
      if (problem.status === 409) setStep(0); // the email is taken
    }
  }

  return (
    <form className="signup" onSubmit={next}>
      <ol className="signup-steps" aria-label="Steps">
        {STEPS.map(({ name }, i) => (
          <li
            key={name}
            className={i <= step ? "reached" : undefined}
            aria-current={i === step ? "step" : undefined}
          >
            {name}
          </li>
        ))}
      </ol>
      <header>
        <h2 ref={heading} tabIndex={-1}>
          {title}
        </h2>
        <p>{hint}</p>
      </header>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div key={step} className="signup-fields">
        {step === 0 && (
          <>
            <NameField required value={name} onChange={setName} />
            <label className="field">
              Email
              <input
                type="email"
                required
                autoComplete="email"
                placeholder="ananya@example.com"
                value={email}
                onChange={(e) => onEmail(e.target.value)}
              />
            </label>
            <PasswordField
              minLength={8}
              placeholder="Choose a password"
              autoComplete="new-password"
              aria-describedby="password-hint"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <p className="hint" id="password-hint">
              At least 8 characters.
            </p>
          </>
        )}
        {step === 1 && (
          <>
            <DietField value={preferences} onChange={setPreferences} cards={DIET_CARDS} />
            <AllergyFields value={preferences} onChange={setPreferences} />
          </>
        )}
        {step === 2 && <DeliveryFields value={preferences} onChange={setPreferences} />}
      </div>
      <div className="signup-actions">
        {step > 0 && (
          <button
            type="button"
            className="button-back"
            disabled={busy}
            onClick={() => {
              setError("");
              setStep(step - 1);
            }}
          >
            Back
          </button>
        )}
        <button className="button-primary" disabled={busy}>
          {isLast ? "Create account" : "Continue"}
        </button>
      </div>
    </form>
  );
}
