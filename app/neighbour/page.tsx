"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { CURRENT_NEIGHBOUR_ID, CURRENT_NEIGHBOUR_NAME } from "../../lib/current-neighbour";
import { supabase } from "../../lib/supabase";

type Dog = { id: string; name: string; care_details: string };
type Checkin = { id: string; message: string; created_at: string };
type IncomingRequest = {
  id: string;
  ownerName: string;
  start: string;
  end: string;
  status: string;
  dogs: Dog[];
  checkins: Checkin[];
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(new Date(value));
}

function formatTime(value: string) {
  return new Intl.DateTimeFormat("en", { timeStyle: "short" }).format(new Date(value));
}

function statusText(status: string) {
  if (status === "pending") return "Needs your reply";
  if (status === "accepted") return "Accepted";
  if (status === "declined") return "Declined";
  if (status === "done") return "Done";
  return status;
}

function statusClass(status: string) {
  return "status " + status;
}

export default function NeighbourPage() {
  const [requests, setRequests] = useState<IncomingRequest[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);
  const selectedRequest = useMemo(
    () => requests.find((request) => request.id === selectedId) ?? requests[0],
    [requests, selectedId],
  );

  useEffect(() => {
    void loadRequests();
    const timer = window.setInterval(() => void loadRequests(false), 5000);
    return () => window.clearInterval(timer);
  }, []);

  async function loadRequests(showLoading = true) {
    if (showLoading) setLoading(true);
    setLoadError("");
    try {
      const [requestsResult, ownersResult] = await Promise.all([
        supabase.from("requests").select("id,owner_id,start,end,status").eq("neighbour_id", CURRENT_NEIGHBOUR_ID).order("start", { ascending: true }),
        supabase.from("owners").select("id,name"),
      ]);
      if (requestsResult.error) throw requestsResult.error;
      if (ownersResult.error) throw ownersResult.error;

      const rows = (requestsResult.data ?? []) as Array<{ id: string; owner_id: string; start: string; end: string; status: string }>;
      const requestIds = rows.map((request) => request.id);
      const [requestDogsResult, checkinsResult] = await Promise.all([
        requestIds.length ? supabase.from("request_dogs").select("request_id,dog_id").in("request_id", requestIds) : Promise.resolve({ data: [], error: null }),
        requestIds.length ? supabase.from("checkins").select("id,request_id,message,created_at").in("request_id", requestIds).order("created_at") : Promise.resolve({ data: [], error: null }),
      ]);
      if (requestDogsResult.error) throw requestDogsResult.error;
      if (checkinsResult.error) throw checkinsResult.error;

      const requestDogRows = (requestDogsResult.data ?? []) as Array<{ request_id: string; dog_id: string }>;
      const dogIds = [...new Set(requestDogRows.map((row) => row.dog_id))];
      const dogsResult = dogIds.length
        ? await supabase.from("dogs").select("id,name,care_details").in("id", dogIds)
        : { data: [], error: null };
      if (dogsResult.error) throw dogsResult.error;

      const ownerMap = new Map((ownersResult.data ?? []).map((owner) => [owner.id, owner.name]));
      const dogMap = new Map((dogsResult.data ?? [] as Dog[]).map((dog) => [dog.id, dog]));
      const dogsByRequest = new Map<string, Dog[]>();
      for (const row of requestDogRows) {
        const dog = dogMap.get(row.dog_id);
        if (dog) dogsByRequest.set(row.request_id, [...(dogsByRequest.get(row.request_id) ?? []), dog]);
      }
      const checkinsByRequest = new Map<string, Checkin[]>();
      for (const row of (checkinsResult.data ?? []) as Array<Checkin & { request_id: string }>) {
        checkinsByRequest.set(row.request_id, [...(checkinsByRequest.get(row.request_id) ?? []), row]);
      }
      setRequests(rows.map((request) => ({
        id: request.id,
        ownerName: ownerMap.get(request.owner_id) ?? "Owner",
        start: request.start,
        end: request.end,
        status: request.status,
        dogs: dogsByRequest.get(request.id) ?? [],
        checkins: checkinsByRequest.get(request.id) ?? [],
      })));
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Could not load requests from Supabase.");
    } finally {
      if (showLoading) setLoading(false);
    }
  }

  async function updateRequestStatus(requestId: string, status: "accepted" | "declined") {
    setSavingId(requestId);
    setActionError("");
    const response = await fetch("/api/requests/" + requestId + "/status", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status, neighbourId: CURRENT_NEIGHBOUR_ID }),
    });
    const result = await response.json() as { error?: string };
    if (!response.ok) setActionError(result.error ?? "Could not update this request.");
    else await loadRequests(false);
    setSavingId(null);
  }

  async function addCheckin(requestId: string, message: string) {
    setSavingId(requestId);
    setActionError("");
    const response = await fetch("/api/checkins", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ requestId, neighbourId: CURRENT_NEIGHBOUR_ID, message: message.trim() }),
    });
    const result = await response.json() as { error?: string };
    if (!response.ok) setActionError(result.error ?? "Could not save this check-in.");
    else await loadRequests(false);
    setSavingId(null);
  }

  if (loading) return <main className="shell"><div className="content"><p className="loading">Loading {CURRENT_NEIGHBOUR_NAME}'s requests...</p></div></main>;

  return <main className="shell"><div className="content">
    <div className="topbar"><span className="brand">veins</span><a className="back-button" href="/owner">Owner demo →</a></div>
    <p className="eyebrow">Neighbour view</p>
    <h1>Hi, {CURRENT_NEIGHBOUR_NAME}.</h1>
    <p className="lede">See requests from your neighbours and share a quick update while you care for their dogs.</p>
    {loadError ? <div className="card form-card"><p className="error">{loadError}</p><button className="secondary" onClick={() => void loadRequests()}>Try again</button></div> : requests.length === 0 ? <div className="empty">No requests for you yet. New requests from Pere will appear here.</div> : <div className="neighbour-requests">{requests.map((request) => <IncomingRequestCard key={request.id} request={request} saving={savingId === request.id} actionError={actionError} onStatus={(status) => void updateRequestStatus(request.id, status)} onCheckin={(message) => void addCheckin(request.id, message)} />)}</div>}
  </div></main>;
}

function IncomingRequestCard({ request, saving, actionError, onStatus, onCheckin }: { request: IncomingRequest; saving: boolean; actionError: string; onStatus: (status: "accepted" | "declined") => void; onCheckin: (message: string) => void }) {
  return <article className="card neighbour-request"><div className="request-meta"><div><p className="eyebrow">Incoming request</p><h2>{request.ownerName} asked for help</h2><p className="request-line">{formatDate(request.start)} · {formatTime(request.start)}–{formatTime(request.end)}</p></div><span className={statusClass(request.status)}>{statusText(request.status)}</span></div>
    <section className="care-list"><h3>Dogs and care details</h3>{request.dogs.length === 0 ? <p className="empty">No dogs were attached to this request.</p> : request.dogs.map((dog) => <div className="care-item" key={dog.id}><strong>{dog.name}</strong><p>{dog.care_details || "No extra care details."}</p></div>)}</section>
    {request.status === "pending" && <div className="button-row section"><button className="primary" disabled={saving} onClick={() => onStatus("accepted")}>Accept</button><button className="secondary" disabled={saving} onClick={() => onStatus("declined")}>Can't this time</button></div>}
    {request.status === "accepted" && <CheckinForm saving={saving} onSubmit={onCheckin} />}
    {request.status === "declined" && <p className="subtle section">You declined this request. Pere can choose another neighbour.</p>}
    {actionError && <p className="error">{actionError}</p>}
    <section className="checkins"><h3>Check-ins</h3>{request.checkins.length === 0 ? <p className="empty">No check-ins yet.</p> : request.checkins.map((checkin) => <div className="checkin" key={checkin.id}><p>{checkin.message}</p><time dateTime={checkin.created_at}>{formatDate(checkin.created_at)}</time></div>)}</section>
  </article>;
}

function CheckinForm({ saving, onSubmit }: { saving: boolean; onSubmit: (message: string) => void }) {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = message.trim();
    if (!trimmed) {
      setError("Write a short update first.");
      return;
    }
    if (trimmed.length > 240) {
      setError("Keep the update under 240 characters.");
      return;
    }
    setError("");
    onSubmit(trimmed);
    setMessage("");
  }

  return <form className="checkin-form section" onSubmit={submit}><label htmlFor="checkin-message">Send a check-in</label><textarea id="checkin-message" value={message} maxLength={240} placeholder="Bruno has had his walk and is relaxing." onChange={(event) => { setMessage(event.target.value); setError(""); }} />{error && <p className="field-error">{error}</p>}<button className="secondary" type="submit" disabled={saving}>Send update</button></form>;
}
