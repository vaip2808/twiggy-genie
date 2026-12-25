import { type FormEvent, useState } from "react";

import { ApiError, login, signup } from "../api";
import dosa from "../assets/dosa.webp";
import { Icon, Logo } from "./Icon";
import { NO_PREFERENCES, PreferenceFields } from "./PreferenceFields";
import type { Preferences } from "../types";

interface Props {
  notice: string;
  onSignIn: (token: string) => void;
}

export function AuthPage({ notice, onSignIn }: Props) {
  const [isNew, setIsNew] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [preferences, setPreferences] = useState<Preferences>(NO_PREFERENCES);
  const [error, setError] = useState(notice);
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { token } = isNew
        ? await signup({ email, password, ...preferences })
        : await login(email, password);
      onSignIn(token);
    } catch (problem) {
      if (!(problem instanceof ApiError)) throw problem;
      setError(problem.message);
      setBusy(false);
    }
  }

  return (
    <main className="auth">
      <section className="auth-pitch">
        <p className="brand">
          <Logo />
        </p>
        <div className="auth-message">
          <h1>Say what you’re hungry for.</h1>
          <div className="auth-example">
            <p>“Something spicy under ₹300, here in 30 minutes, no peanuts.”</p>
            <ul aria-label="What Genie understands">
              <li className="chip chip-number">
                <Icon name="rupee" size={18} /> Under 300
              </li>
              <li className="chip chip-number">
                <Icon name="clock" size={18} /> 30 min
              </li>
              <li className="chip">
                <Icon name="shield" size={18} /> No peanuts
              </li>
            </ul>
          </div>
          <p className="auth-promise">
            Genie finds a dish that fits your diet and fills your tiffin. Nothing is ordered
            until you say yes.
          </p>
        </div>
        <img
          className="auth-photo"
          src={dosa}
          width={718}
          height={220}
          alt="A crisp dosa with bowls of sambar and coconut chutney"
        />
      </section>
      <form className="auth-form" onSubmit={submit}>
        <header>
          <h2>{isNew ? "Create your account" : "Log in"}</h2>
          <p>
            {isNew
              ? "Genie only adds dishes that fit what you tell us here."
              : "Pick up where your tiffin left off."}
          </p>
        </header>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <label className="field">
          Email
          <input
            type="email"
            required
            autoComplete="email"
            placeholder="ananya@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <div className="password">
          <label className="field">
            Password
            <input
              type="password"
              required
              minLength={isNew ? 8 : undefined}
              maxLength={128}
              placeholder={isNew ? "Choose a password" : "Enter your password"}
              autoComplete={isNew ? "new-password" : "current-password"}
              aria-describedby={isNew ? "password-hint" : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {!isNew && (
            <button type="button" className="forgot" onClick={() => setForgot(true)}>
              Forgot password?
            </button>
          )}
        </div>
        {forgot && !isNew && (
          <p className="hint" role="status">
            Password reset isn’t available yet. You can create a new account instead.
          </p>
        )}
        {isNew && (
          <p className="hint" id="password-hint">
            At least 8 characters.
          </p>
        )}
        {isNew && <PreferenceFields value={preferences} onChange={setPreferences} />}
        <button className="button-primary" disabled={busy}>
          {isNew ? "Create account" : "Log in to Genie"}
        </button>
        <p className="auth-switch">
          {isNew ? "Already have an account? " : "New to Twiggy? "}
          <button
            type="button"
            className="button-link"
            onClick={() => {
              setIsNew(!isNew);
              setError("");
              setForgot(false);
            }}
          >
            {isNew ? "Log in" : "Create an account"}
          </button>
        </p>
      </form>
    </main>
  );
}
