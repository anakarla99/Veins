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

  return <main className="shell"><div className="content"><div className="sign-in-art" aria-hidden="true" /><h1>Neighbourly dog care, with real neighbours.</h1><p className="lede">Share care notes, arrange a sit and stay in touch with neighbours you trust.</p><button className="primary" onClick={() => void signInWithGoogle()} disabled={loading}>{loading ? "Opening Google…" : "Continue with Google"}</button>{error && <p className="error">{error}</p>}</div></main>;
}
