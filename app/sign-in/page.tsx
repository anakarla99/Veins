"use client";

import { useEffect, useState, type FormEvent } from "react";
import PasswordField from "../../components/PasswordField";
import { authMessage, callbackUrl, returnPath } from "../../lib/auth-flow";
import { supabase } from "../../lib/supabase";

type Mode = "signin" | "signup" | "forgot";

export default function SignInPage() {
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState<"google" | "email" | null>(null);
  const signup = mode === "signup";
  const forgot = mode === "forgot";

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("error") === "callback") {
      setError("That sign-in link couldn’t be opened. Try signing in here or request a new link in this browser.");
    }
  }, []);

  function changeMode(next: Mode) {
    setMode(next);
    setError("");
    setNotice("");
  }

  async function authenticate(method: "google" | "email", fields?: FormData) {
    if (busy) return;
    setBusy(method);
    setError("");
    setNotice("");
    const next = returnPath(new URLSearchParams(window.location.search).get("next"));
    const callback = callbackUrl(window.location.origin, next, forgot && method === "email");
    const address = email.trim();
    try {
      if (method === "google") {
        const { error } = await supabase.auth.signInWithOAuth({
          provider: "google", options: { redirectTo: callback },
        });
        if (error) setError(authMessage(error));
        return;
      }

      if (forgot) {
        const { error } = await supabase.auth.resetPasswordForEmail(address, { redirectTo: callback });
        if (error) setError(authMessage(error));
        else setNotice("If there’s an account for this email, open the reset link in this browser to choose a new password.");
        return;
      }

      const password = String(fields?.get("password") ?? "");
      const { data, error } = signup
        ? await supabase.auth.signUp({ email: address, password, options: { emailRedirectTo: callback } })
        : await supabase.auth.signInWithPassword({ email: address, password });
      if (error) {
        setError(authMessage(error));
      } else if (data.session) {
        window.location.replace(next);
      } else {
        setNotice("Check your inbox and spam folder. Open the confirmation link in this browser, then sign in. Already registered? Sign in instead.");
      }
    } catch {
      setError("Couldn’t reach the sign-in service. Check your connection and try again.");
    } finally { setBusy(null); }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void authenticate("email", new FormData(event.currentTarget));
  }

  return <main className="shell"><div className="content auth-content">
    <div className="auth-intro">
      <h1>{forgot ? "Reset your password" : signup ? "Create your account" : "Pet care from neighbours you trust."}</h1>
      <div className="sign-in-art" aria-hidden="true" />
    </div>
    {!forgot && <>
      <button className="secondary google-button" onClick={() => authenticate("google")} disabled={!!busy}>
        {busy === "google" ? "Opening Google…" : "Continue with Google"}
      </button>
      <div className="auth-divider">or use email</div>
    </>}
    {error && <p className="error" role="alert">{error}</p>}
    {notice ? <p className="auth-notice" role="status">{notice}</p> :
      <form method="post" onSubmit={submit}>
        {forgot && <p className="subtle">Enter your email to receive a password reset link.</p>}
        <div className="field">
          <label htmlFor="email">Email address</label>
          <input id="email" name="email" type="email" required autoComplete="email" autoCapitalize="none"
            spellCheck={false} placeholder="you@example.com" value={email} onChange={event => setEmail(event.target.value)} />
        </div>
        {!forgot && <PasswordField key={mode} existing={!signup} />}
        {mode === "signin" && <button className="back-button forgot" type="button" disabled={!!busy}
          onClick={() => changeMode("forgot")}>Forgot password?</button>}
        <button className="primary" type="submit" disabled={!!busy}>
          {busy === "email" ? "Please wait…" : forgot ? "Send reset link" : signup ? "Create account" : "Sign in"}
        </button>
      </form>}
    <div className="auth-switch">
      {mode === "signin" ? <>New to Veïns? <button disabled={!!busy} className="back-button" onClick={() => changeMode("signup")}>Create account</button></>
        : <button disabled={!!busy} className="back-button" onClick={() => changeMode("signin")}>Back to sign in</button>}
    </div>
  </div></main>;
}
