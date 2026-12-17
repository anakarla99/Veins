"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { petIcon } from "../../lib/pets";
import { supabase } from "../../lib/supabase";

type Action = "view" | "accepted" | "declined" | "checkin";
type GuestSit = {
  status: "pending" | "accepted" | "declined";
  start: string;
  end: string;
  pets: { name: string; species: string }[] | null;
};

export default function GuestPage() {
  const [sit, setSit] = useState<GuestSit | null>(null);
  const [busy, setBusy] = useState<Action | null>("view");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [sent, setSent] = useState(false);
  const [now, setNow] = useState(0);
  const token = useRef("");

  async function act(action: Action) {
    setBusy(action);
    setError("");
    setSent(false);
    try {
      if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(token.current)) return;
      const { data, error } = await supabase.rpc("guest_sit", {
        link_token: token.current, action, note: action === "checkin" ? note.trim() : null,
      });
      if (error?.message === "Update limit reached") {
        setError("This sit has reached its check-in limit. Contact the owner directly.");
        return;
      }
      if (error) throw error;
      setSit(data);
      setNow(Date.now());
      if (data && action === "checkin") { setNote(""); setSent(true); }
    } catch {
      setError("Couldn’t confirm the update. Check your connection and reload the sit.");
    } finally { setBusy(null); }
  }

  useEffect(() => {
    token.current = window.location.hash.slice(1);
    void act("view");
    const reload = () => window.location.reload();
    window.addEventListener("hashchange", reload);
    const timer = window.setInterval(() => setNow(Date.now()), 10000);
    return () => { window.clearInterval(timer); window.removeEventListener("hashchange", reload); };
  }, []);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!busy && note.trim()) void act("checkin");
  }

  const expired = sit && now >= Date.parse(sit.end);
  return <main className="shell"><div className="content">
    <p className="eyebrow">Private guest link</p>
    {error && <div className="error" role="alert">{error} <button className="back-button" disabled={!!busy} onClick={() => act("view")}>Reload sit</button></div>}
    {!sit && busy && <p role="status">Opening sit…</p>}
    {(!sit || expired) && !busy && !error && <>
      <h1>This link is unavailable.</h1>
      <p>It may have expired or been closed. Ask the owner in WhatsApp.</p>
    </>}
    {sit && !expired && <>
      <h1>{sit.status === "pending" ? "Can you help?" : sit.status === "declined" ? "You declined this sit." : "You’re confirmed."}</h1>
      <div className="card connection">
        {sit.pets?.map((pet, i) => <p key={i}><strong>{petIcon(pet.species)} {pet.name}</strong> · {pet.species}</p>)}
        <p>{new Date(sit.start).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })} – {new Date(sit.end).toLocaleTimeString(undefined, { timeStyle: "short" })} (your time)</p>
        {sit.status === "pending" && <div className="button-row">
          <button className="primary" disabled={!!busy} onClick={() => act("accepted")}>Accept sit</button>
          <button className="secondary" disabled={!!busy} onClick={() => act("declined")}>Can’t this time</button>
        </div>}
        {sit.status === "accepted" && (now < Date.parse(sit.start) ?
          <p>Come back to this link when the sit starts to send a check-in.</p> :
          <form className="checkin-form" onSubmit={submit}>
            <label htmlFor="note">Send an update to the owner</label>
            <textarea id="note" maxLength={240} rows={3} disabled={!!busy} value={note}
              onChange={event => { setNote(event.target.value); setSent(false); }} />
            <button className="primary" disabled={!!busy || !note.trim()}>{busy === "checkin" ? "Sending…" : "Send check-in"}</button>
            {sent && <p role="status">Check-in sent to the owner.</p>}
          </form>)}
      </div>
      <p className="subtle section">Your response goes to the owner in Veïns. Keep this link private. Ask the owner directly for care instructions.</p>
    </>}
  </div></main>;
}
