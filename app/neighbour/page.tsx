"use client";

import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { petIcon } from "../../lib/pets";
import Avatar from "../../components/Avatar";
import { supabase } from "../../lib/supabase";

type Dog = { species: string; id: string; name: string; care_details: string };
type Checkin = { id: string; message: string; created_at: string };
type Sit = {
  id: string;
  requester: string;
  photo: string | null;
  start: string;
  end: string;
  status: string;
  completed_at: string | null;
  dogs: Dog[];
  checkins: Checkin[];
};

async function fetchSits(): Promise<Sit[]> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Your session has ended. Please sign in again.");
  const { data: rows, error } = await supabase.from("requests")
    .select("id,requester_id,start,end,status,completed_at")
    .eq("sitter_id", user.id).order("start", { ascending: false });
  if (error) throw error;
  if (!rows.length) return [];

  const ids = rows.map(row => row.id);
  const owners = [...new Set(rows.map(row => row.requester_id))];
  // The participant view exposes names, never private contact details.
  const [profiles, links, messages] = await Promise.all([
    supabase.from("visible_profiles").select("id,display_name,avatar").in("id", owners),
    supabase.from("request_dogs").select("request_id,dog_id").in("request_id", ids),
    supabase.from("checkins").select("id,request_id,message,created_at")
      .in("request_id", ids).order("created_at"),
  ]);
  if (profiles.error) throw profiles.error;
  if (links.error) throw links.error;
  if (messages.error) throw messages.error;
  const dogIds = [...new Set(links.data.map(link => link.dog_id))];
  const dogs = dogIds.length
    ? await supabase.from("dogs").select("id,name,species,care_details").in("id", dogIds)
    : { data: [], error: null };
  if (dogs.error) throw dogs.error;

  const names = new Map(profiles.data.map(profile => [profile.id, profile]));
  const dogMap = new Map(dogs.data.map(dog => [dog.id, dog as Dog]));
  return rows.map(row => ({
    ...row,
    photo: names.get(row.requester_id)?.avatar ?? null,
    requester: names.get(row.requester_id)?.display_name?.trim() || "A neighbour",
    dogs: links.data.filter(link => link.request_id === row.id)
      .map(link => dogMap.get(link.dog_id)).filter((dog): dog is Dog => !!dog),
    checkins: messages.data.filter(message => message.request_id === row.id),
  })).sort((a, b) => Number(b.status === "pending") - Number(a.status === "pending"));
}

export default function NeighbourPage() {
  const [sits, setSits] = useState<Sit[] | null>(null);
  const [error, setError] = useState("");
  const version = useRef(0);

  const refresh = useCallback(async () => {
    const current = ++version.current;
    try {
      const result = await fetchSits();
      if (current !== version.current) return;
      setSits(result);
      setError("");
    } catch (cause) {
      if (current === version.current) {
        setError(cause instanceof Error ? cause.message : "Could not load your sits. Please try again.");
      }
    }
  }, []);

  useEffect(() => {
    void refresh();
    const update = () => { if (!document.hidden) void refresh(); };
    const timer = window.setInterval(update, 10000);
    // Dog links are inserted just after the request itself.
    let debounce: number;
    const incoming = () => {
      window.clearTimeout(debounce);
      debounce = window.setTimeout(update, 500);
    };
    window.addEventListener("veins:sits", incoming);
    document.addEventListener("visibilitychange", update);
    return () => {
      version.current++;
      window.clearTimeout(debounce);
      window.removeEventListener("veins:sits", incoming);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [refresh]);

  return (
    <main className="shell">
      <div className="content">
        <p className="eyebrow">Helping neighbours</p>
        <h1>Your sits</h1>
        {error && <div role="alert" className="error">{error} <button className="back-button" onClick={refresh}>Retry</button></div>}
        {!sits && !error && <p role="status">Loading your sits…</p>}
        {sits?.length === 0 && !error && <div className="empty">No sits yet.</div>}
        <div className="neighbour-requests">
          {sits?.map(sit => <SitCard key={sit.id} sit={sit} refresh={refresh} />)}
        </div>
      </div>
    </main>
  );
}

type Action = "accepted" | "declined" | "complete" | "checkin";

function SitCard({ sit, refresh }: { sit: Sit; refresh: () => Promise<void> }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState<Action | null>(null);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  async function submit(action: Action) {
    if (busy) return;
    setError("");
    setSent(false);
    const checkin = action === "checkin";
    if (checkin && (!message.trim() || message.trim().length > 240)) {
      setError("Enter a message of 1–240 characters.");
      return;
    }
    const route = action === "complete" ? "complete" : "status";
    const url = checkin ? "/api/checkins" : `/api/requests/${sit.id}/${route}`;
    setBusy(action);
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(checkin ? { requestId: sit.id, message: message.trim() } : { status: action }),
      });
      if (response.redirected) throw new Error("Your session has ended. Please sign in again.");
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(result?.error || "Could not save your update.");
      }
      if (checkin) {
        setMessage("");
        setSent(true);
      }
      if (route === "status" && !checkin) window.dispatchEvent(new Event("veins:answered"));
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save your update. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submit("checkin");
  }

  return (
    <article className="card neighbour-request">
      <div className="request-meta">
        <div className="person"><Avatar name={sit.requester} photo={sit.photo} /><h2>From {sit.requester}</h2></div>
        <span className={"status " + sit.status}>{sit.status}</span>
      </div>
      <p className="request-line">
        {new Date(sit.start).toLocaleDateString(undefined, { dateStyle: "medium" })} · {" "}
        {new Date(sit.start).toLocaleTimeString([], { timeStyle: "short" })}–{new Date(sit.end).toLocaleTimeString([], { timeStyle: "short" })}
      </p>
      {sit.status === "cancelled" ? <p className="subtle">The owner cancelled this request.</p> :
      <section className="care-list" aria-label="Care details">
        {sit.dogs.map(dog => <div className="care-item" key={dog.id}>
          <strong>{petIcon(dog.species)} {dog.name} · {dog.species}</strong><p>{dog.care_details || "No care details."}</p>
        </div>)}
      </section>}
      {sit.status === "pending" && !sit.dogs.length && <p role="status">Loading pet details…</p>}
      {sit.status === "pending" && sit.dogs.length > 0 && <div className="button-row section">
        <button className="primary" disabled={!!busy} onClick={() => submit("accepted")}>Accept</button>
        <button className="secondary" disabled={!!busy} onClick={() => submit("declined")}>Decline</button>
      </div>}
      {(sit.status === "accepted" || sit.status === "done") && (
        <section className="checkins">
          <h3>Check-ins</h3>
          {!sit.checkins.length && <p className="subtle">No check-ins yet.</p>}
          {sit.checkins.map(item => <div key={item.id} className="checkin">
            <p>{item.message}</p>
            <time dateTime={item.created_at}>{new Date(item.created_at).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" })}</time>
          </div>)}
        </section>
      )}
      {sit.status === "accepted" && <>
        <form className="checkin-form section" onSubmit={send}>
          <label htmlFor={"update-" + sit.id}>Update for {sit.requester}</label>
          <textarea id={"update-" + sit.id} rows={3} maxLength={240} value={message}
            placeholder="How are the pets doing?" disabled={!!busy}
            onChange={event => { setMessage(event.target.value); setError(""); setSent(false); }} />
          <span className="subtle">{message.length}/240</span>
          <button type="submit" className="primary" disabled={!!busy}>
            {busy === "checkin" ? "Sending…" : "Send check-in"}
          </button>
          {sent && <p role="status" className="subtle">Check-in sent.</p>}
        </form>
        <button className="secondary section" disabled={!!busy} onClick={() => submit("complete")}>Mark sit complete</button>
      </>}
      {error && <p role="alert" className="error">{error}</p>}
      {sit.completed_at && <p className="subtle">Completed {new Date(sit.completed_at).toLocaleDateString()}</p>}
    </article>
  );
}
