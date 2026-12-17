"use client";

import { useState, type FormEvent } from "react";
import PasswordField from "../../components/PasswordField";
import { authMessage, returnPath } from "../../lib/auth-flow";
import { supabase } from "../../lib/supabase";

export default function ResetPasswordPage() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const password = String(new FormData(event.currentTarget).get("password") ?? "");
    setBusy(true);
    setError("");
    try {
      const result = await supabase.auth.updateUser({ password });
      if (result.error) {
        setError(authMessage(result.error));
        setBusy(false);
        return;
      }
      window.location.replace(returnPath(new URLSearchParams(window.location.search).get("next")));
    } catch {
      setError("Password not saved. Check your connection and try again.");
      setBusy(false);
    }
  }

  return <main className="shell"><div className="content auth-content">
    <h1>Choose a new password</h1>
    <form method="post" onSubmit={save}>
      <PasswordField />
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary" disabled={busy}>{busy ? "Saving…" : "Save password and continue"}</button>
    </form>
  </div></main>;
}
