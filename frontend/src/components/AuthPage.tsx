import { type FormEvent, useState } from "react";

import { ApiError, login } from "../api";
import { FoodVideo } from "./FoodVideo";
import { Logo } from "./Icon";
import { PasswordField } from "./PasswordField";
import { SignUp } from "./SignUp";

interface Props {
  notice: string;
  onSignIn: (token: string) => void;
}

export function AuthPage({ notice, onSignIn }: Props) {
  const [isNew, setIsNew] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(notice);
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      onSignIn((await login(email, password)).token);
    } catch (problem) {
      if (!(problem instanceof ApiError)) throw problem;
      setError(problem.message);
      setBusy(false);
    }
  }

  return (
    <main className="auth">
      <section className="auth-pitch">
        <FoodVideo />
        <p className="brand">
          <Logo />
        </p>
        <div className="auth-message">
          <h1>Say what you’re hungry for.</h1>
          <p className="auth-promise">
            Genie finds a dish that fits your diet and fills your tiffin. Nothing is ordered
            until you say yes.
          </p>
        </div>
      </section>
      <div className="auth-form">
        {isNew ? (
          <SignUp email={email} onEmail={setEmail} onSignIn={onSignIn} />
        ) : (
          <form onSubmit={submit}>
            <header>
              <h2>Log in</h2>
              <p>Pick up where your tiffin left off.</p>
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
            <div className="login-password">
              <PasswordField
                placeholder="Enter your password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button type="button" className="forgot" onClick={() => setForgot(true)}>
                Forgot password?
              </button>
            </div>
            {forgot && (
              <p className="hint" role="status">
                Password reset isn’t available yet. You can create a new account instead.
              </p>
            )}
            <button className="button-primary" disabled={busy}>
              Log in to Genie
            </button>
          </form>
        )}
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
      </div>
    </main>
  );
}
