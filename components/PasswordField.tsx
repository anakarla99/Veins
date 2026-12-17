"use client";

import { useState } from "react";

export default function PasswordField({ existing = false }: { existing?: boolean }) {
  const [visible, setVisible] = useState(false);
  return <div className="field">
    <label htmlFor="password">{existing ? "Password" : "New password"}</label>
    <div className="password-input">
      <input id="password" name="password" required type={visible ? "text" : "password"}
        autoComplete={existing ? "current-password" : "new-password"}
        minLength={existing ? undefined : 8} aria-describedby={existing ? undefined : "password-help"} />
      <button type="button" className="back-button" onClick={() => setVisible(!visible)}
        aria-label={visible ? "Hide password" : "Show password"}>{visible ? "Hide" : "Show"}</button>
    </div>
    {!existing && <small id="password-help" className="subtle">Use at least 8 characters.</small>}
  </div>;
}
