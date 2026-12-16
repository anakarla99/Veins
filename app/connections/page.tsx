"use client";

import { useState } from "react";
import { supabase } from "../../lib/supabase";

export default function ConnectionsPage() {
  const [invite, setInvite] = useState("");
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);

  async function createInvite() {
    setCreating(true); setError("");
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setError("Your session has ended. Please sign in again."); setCreating(false); return; }
    const { data, error: insertError } = await supabase.from("connections").insert({ inviter_id: user.id }).select("invite_token").single();
    if (insertError || !data) { setError(insertError?.message ?? "Could not create an invite."); setCreating(false); return; }
    setInvite(window.location.origin + "/invite/" + data.invite_token);
    setCreating(false);
  }

  const message = invite ? "Join me on Veins so we can help each other with dog care: " + invite : "";
  const whatsapp = invite ? "https://wa.me/?text=" + encodeURIComponent(message) : "";

  return <main className="shell"><div className="content"><div className="topbar"><span className="brand">veins</span><a className="back-button" href="/owner">Back home →</a></div><p className="eyebrow">Your neighbours</p><h1>Invite someone you know.</h1><p className="lede">Veins is for neighbours who already trust each other. Each invite link can be used once.</p><div className="card form-card"><button className="primary" onClick={() => void createInvite()} disabled={creating}>{creating ? "Creating…" : "Create invite link"}</button>{error && <p className="error">{error}</p>}{invite && <div className="section"><label className="field"><span>Invite link</span><input readOnly value={invite} onFocus={(event) => event.currentTarget.select()} /></label><div className="button-row"><button className="secondary" onClick={() => void navigator.clipboard.writeText(invite)}>Copy link</button><a className="primary" href={whatsapp} target="_blank" rel="noreferrer">Share on WhatsApp</a></div></div>}</div></div></main>;
}
