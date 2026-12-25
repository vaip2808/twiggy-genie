import { type InputHTMLAttributes, useState } from "react";

/** A password that can be shown while typing it. */
export function PasswordField(props: InputHTMLAttributes<HTMLInputElement>) {
  const [shown, setShown] = useState(false);
  return (
    <div className="password">
      <label className="field">
        Password
        <input {...props} type={shown ? "text" : "password"} required maxLength={128} />
      </label>
      <button
        type="button"
        className="show-password"
        aria-label={shown ? "Hide password" : "Show password"}
        onClick={() => setShown(!shown)}
      >
        {shown ? "Hide" : "Show"}
      </button>
    </div>
  );
}
