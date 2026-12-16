"use client";

import { FormEvent, useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";

type Dog = { id: string; name: string; care_details: string };
type Sit = { id: string; requester_id: string; start: string; end: string; status: string; completed_at: string | null; dogs: Dog[] };

export default function NeighbourPage() {
  const [sits, setSits] = useState<Sit[]>([]); const [error, setError] = useState("");
  async function load() {
    const { data: { user } } = await supabase.auth.getUser(); if (!user) return setError("Your session has ended.");
    const { data, error: loadError } = await supabase.from("requests").select("id,requester_id,start,end,status,completed_at").eq("sitter_id", user.id).order("start", { ascending: false });
    if (loadError) return setError(loadError.message);
    const ids = (data ?? []).map((sit) => sit.id);
    const links = ids.length ? await supabase.from("request_dogs").select("request_id,dog_id").in("request_id", ids) : { data: [], error: null };
    const dogIds = [...new Set((links.data ?? []).map((link) => link.dog_id))];
    const dogs = dogIds.length ? await supabase.from("dogs").select("id,name,care_details").in("id", dogIds) : { data: [], error: null };
    if (links.error || dogs.error) return setError(links.error?.message ?? dogs.error?.message ?? "Could not load sits.");
    const dogMap = new Map((dogs.data ?? []).map((dog) => [dog.id, dog as Dog]));
    setSits((data ?? []).map((sit) => ({ ...sit, dogs: (links.data ?? []).filter((link) => link.request_id === sit.id).map((link) => dogMap.get(link.dog_id)).filter(Boolean) as Dog[] })));
  }
  useEffect(() => { void load(); }, []);
  async function answer(id: string, status: "accepted" | "declined") { const response = await fetch("/api/requests/" + id + "/status", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ status }) }); if (!response.ok) { const result = await response.json() as { error?: string }; setError(result.error ?? "Could not update sit."); } else await load(); }
  async function complete(id: string) { const response = await fetch("/api/requests/" + id + "/complete", { method: "POST" }); if (!response.ok) { const result = await response.json() as { error?: string }; setError(result.error ?? "Could not complete sit."); } else await load(); }
  return <main className="shell"><div className="content"><div className="topbar"><span className="brand">veins</span><a className="back-button" href="/history">History →</a></div><p className="eyebrow">Helping neighbours</p><h1>Your sits</h1>{error && <p className="error">{error}</p>}{sits.length === 0 ? <div className="empty">No sits yet.</div> : <div className="neighbour-requests">{sits.map((sit) => <article className="card neighbour-request" key={sit.id}><div className="request-meta"><div><h2>{new Date(sit.start).toLocaleDateString()}</h2><p>{new Date(sit.start).toLocaleTimeString([], { timeStyle: "short" })}–{new Date(sit.end).toLocaleTimeString([], { timeStyle: "short" })}</p></div><span className={"status " + sit.status}>{sit.status}</span></div><section className="care-list">{sit.dogs.map((dog) => <div className="care-item" key={dog.id}><strong>{dog.name}</strong><p>{dog.care_details || "No care details."}</p></div>)}</section>{sit.status === "pending" && <div className="button-row section"><button className="primary" onClick={() => void answer(sit.id, "accepted")}>Accept</button><button className="secondary" onClick={() => void answer(sit.id, "declined")}>Decline</button></div>}{sit.status === "accepted" && <button className="primary section" onClick={() => void complete(sit.id)}>Mark sit complete</button>}{sit.status === "done" && <p className="subtle section">Completed {sit.completed_at ? new Date(sit.completed_at).toLocaleDateString() : ""}</p>}</article>)}</div>}</div></main>;
}
