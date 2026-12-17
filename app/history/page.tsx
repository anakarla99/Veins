"use client";

import { useEffect, useState } from "react";
import { displayStatus } from "../../lib/guest";
import { supabase } from "../../lib/supabase";

type Sit = { id: string; requester_id: string; sitter_id: string | null; guest_name: string | null; end: string; start: string; status: string; completed_at: string | null };

export default function HistoryPage() {
  const [sits, setSits] = useState<Sit[]>([]); const [names, setNames] = useState(new Map<string, string>()); const [ratings, setRatings] = useState(new Map<string, number>()); const [error, setError] = useState("");
  useEffect(() => { void (async () => {
    const { data: { user } } = await supabase.auth.getUser(); if (!user) return setError("Your session has ended.");
    const { data, error: sitError } = await supabase.from("requests").select("id,requester_id,sitter_id,guest_name,start,end,status,completed_at").or("requester_id.eq." + user.id + ",sitter_id.eq." + user.id).order("start", { ascending: false });
    if (sitError) return setError(sitError.message); const rows = (data ?? []) as Sit[]; setSits(rows.map(row => ({ ...row, status: displayStatus(row) })));
    const ids = rows.map((sit) => sit.id); const people = [...new Set(rows.map((sit) => sit.requester_id === user.id ? sit.sitter_id : sit.requester_id).filter(Boolean))];
    const [profiles, ratingRows] = await Promise.all([people.length ? supabase.from("visible_profiles").select("id,display_name").in("id", people) : Promise.resolve({ data: [], error: null }), ids.length ? supabase.from("ratings").select("request_id,stars").in("request_id", ids) : Promise.resolve({ data: [], error: null })]);
    if (profiles.error || ratingRows.error) return setError(profiles.error?.message ?? ratingRows.error?.message ?? "Could not load history.");
    setNames(new Map((profiles.data ?? []).map((profile) => [profile.id, profile.display_name]))); setRatings(new Map((ratingRows.data ?? []).map((rating) => [rating.request_id, rating.stars])));
  })(); }, []);
  return <main className="shell"><div className="content"><p className="eyebrow">History</p><h1>Past sits</h1>{error && <p className="error">{error}</p>}{sits.length === 0 ? <div className="empty">No sit history yet.</div> : sits.map((sit) => <article className="card request-card" key={sit.id}><div className="request-meta"><div><h2>{sit.guest_name ? sit.guest_name + " · WhatsApp" : names.get(sit.requester_id) || names.get(sit.sitter_id ?? "") || "Neighbour"}</h2><p>{new Date(sit.start).toLocaleDateString()}</p><p>{sit.completed_at ? "Completed " + new Date(sit.completed_at).toLocaleDateString() : sit.status === "cancelled" ? "Cancelled by owner" : sit.guest_name ? "Guest link" : "Not completed"}</p>{ratings.has(sit.id) && <p>Rating: {ratings.get(sit.id)} / 5</p>}</div><span className={"status " + sit.status}>{sit.status}</span></div></article>)}</div></main>;
}
