"use client";

import { useState } from "react";
import { supabase } from "../../lib/supabase";

export default function SignInPage() {
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function signInWithGoogle() {
    setLoading(true);
    setError("");
    const requestedPath = new URLSearchParams(window.location.search).get("next");
    const next = requestedPath?.startsWith("/") ? requestedPath : "/owner";
    const { error: signInError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin + "/auth/callback?next=" + encodeURIComponent(next) },
    });
    if (signInError) {
      setError(signInError.message);
      setLoading(false);
    }
  }

  return <main className="shell"><div className="content"><p className="eyebrow">veins</p><h1>Neighbourly dog care, with real neighbours.</h1><p className="lede">Sign in so people trusting each other with their animals know who they are talking to.</p><button className="primary" onClick={() => void signInWithGoogle()} disabled={loading}>{loading ? "Opening Google…" : "Continue with Google"}</button>{error && <p className="error">{error}</p>}</div></main>;
}
