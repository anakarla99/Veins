"use client";

import { FormEvent, useEffect, useMemo, useState, useRef } from "react";
import { displayStatus } from "../lib/guest";
import { GuestShare, type CreateGuest } from "./WhatsAppSit";
import Contacts from "./Contacts";
import { petIcon } from "../lib/pets";
import Avatar from "./Avatar";
import ConfirmAction from "./ConfirmAction";
import { distanceLabel } from "../lib/distance";
import { neighboursByDistance, type Neighbour } from "../lib/neighbours";
import { supabase } from "../lib/supabase";

type Screen = "home" | "new" | "neighbours" | "sent";
type Dog = { species: string; id: string; name: string; careDetails: string };

type Checkin = { id: string; message: string; created_at: string };
type RequestSummary = {
  id: string;
  guest: boolean;
  neighbourId: string;
  neighbourName: string;
  start: string;
  end: string;
  status: string;
  dogIds: string[];
  dogNames: string[];
  checkins: Checkin[];
  completedAt: string | null;
  rating: number | null;
};
type Draft = { date: string; start: string; end: string; dogIds: string[]; careDetails: Record<string, string>; preferredSitterId?: string };
type Errors = Partial<Record<"date" | "time" | "dogs", string>> & { care?: Record<string, string> };


const emptyDraft: Draft = { date: "", start: "09:00", end: "17:00", dogIds: [], careDetails: {} };

function localDateString(offsetDays = 0) {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return year + "-" + month + "-" + day;
}

function localDateValue(value: Date) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return year + "-" + month + "-" + day;
}

function localTimeValue(value: Date) {
  return String(value.getHours()).padStart(2, "0") + ":" + String(value.getMinutes()).padStart(2, "0");
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(new Date(value));
}

function formatTime(value: string) {
  return new Intl.DateTimeFormat("en", { timeStyle: "short" }).format(new Date(value));
}

function statusText(status: string) {
  if (status === "cancelled") return "Cancelled";
  if (status === "expired") return "Link expired";
  if (status === "ended") return "Sit ended";
  if (status === "pending") return "Waiting for reply";
  if (status === "accepted") return "Confirmed";
  if (status === "declined") return "Declined";
  if (status === "done" || status === "completed") return "Completed";
  return status;
}

function statusClass(status: string) {
  return "status " + status;
}

export default function OwnerHome({ name }: { name: string }) {
  const [screen, setScreen] = useState<Screen>("home");
  const [dogs, setDogs] = useState<Dog[]>([]);
  const [neighbours, setNeighbours] = useState<Neighbour[]>([]);
  const [requests, setRequests] = useState<RequestSummary[]>([]);
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [errors, setErrors] = useState<Errors>({});
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingNeighbourId, setSavingNeighbourId] = useState<string | null>(null);
  const [savingCareDetails, setSavingCareDetails] = useState(false);
  const version = useRef(0);
  const [minDate, setMinDate] = useState("");

  const selectedRequest = useMemo(
    () => requests.find((request) => request.id === selectedRequestId) ?? requests[0],
    [requests, selectedRequestId],
  );

  useEffect(() => {
    setMinDate(localDateString(1));
    void loadData();
  }, []);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("screen") === "neighbours") {
      // A link from a decline email has no dates or dog selection yet.
      setScreen("new");
    }
  }, []);

  useEffect(() => {
    if (screen === "new" || screen === "neighbours") return;
    const timer = window.setInterval(() => void loadData(false), 5000);
    return () => window.clearInterval(timer);
  }, [screen]);

  async function loadData(showLoading = true) {
    const current = ++version.current;
    if (showLoading) setLoading(true);
    setLoadError("");
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Your session has ended. Please sign in again.");
      const [dogsResult, requestsResult] = await Promise.all([
        supabase.from("dogs").select("id,name,species,care_details").eq("owner_id", user.id).order("name"),
        supabase.from("requests").select("id,sitter_id,guest_name,start,end,status,completed_at").eq("requester_id", user.id).order("start", { ascending: false }),
      ]);
      if (dogsResult.error) throw dogsResult.error;
      if (requestsResult.error) throw requestsResult.error;

      const neighbourIds = [...new Set(requestsResult.data.map(row => row.sitter_id).filter(Boolean))];
      const neighbourProfilesResult = neighbourIds.length
        ? await supabase.from("visible_profiles").select("id,display_name").in("id", neighbourIds).order("display_name")
        : { data: [], error: null };
      if (neighbourProfilesResult.error) throw neighbourProfilesResult.error;
      const dogRows = (dogsResult.data ?? []).map((row) => {
        const dog = row as { species: string; id: string; name: string; care_details?: string | null };
        return { species: dog.species, id: dog.id, name: dog.name, careDetails: dog.care_details ?? "" };
      });
      const neighbourRows = (neighbourProfilesResult.data ?? []).map((row) => ({ id: row.id, name: row.display_name }));
      const requestRows = (requestsResult.data ?? []) as Array<{ id: string; sitter_id: string | null; guest_name: string | null; start: string; end: string; status: string; completed_at: string | null }>;
      const requestIds = requestRows.map((request) => request.id);
      const [requestDogsResult, checkinsResult, ratingsResult] = await Promise.all([
        requestIds.length ? supabase.from("request_dogs").select("request_id,dog_id").in("request_id", requestIds) : Promise.resolve({ data: [], error: null }),
        requestIds.length ? supabase.from("checkins").select("id,request_id,message,created_at").in("request_id", requestIds).order("created_at") : Promise.resolve({ data: [], error: null }),
        requestIds.length ? supabase.from("ratings").select("request_id,stars").in("request_id", requestIds) : Promise.resolve({ data: [], error: null }),
      ]);
      if (requestDogsResult.error) throw requestDogsResult.error;
      if (checkinsResult.error) throw checkinsResult.error;
      if (ratingsResult.error) throw ratingsResult.error;

      const neighbourMap = new Map(neighbourRows.map((neighbour) => [neighbour.id, neighbour.name]));
      const dogMap = new Map(dogRows.map((dog) => [dog.id, dog.name]));
      const requestDogMap = new Map<string, string[]>();
      for (const row of (requestDogsResult.data ?? []) as Array<{ request_id: string; dog_id: string }>) {
        requestDogMap.set(row.request_id, [...(requestDogMap.get(row.request_id) ?? []), dogMap.get(row.dog_id) ?? "Pet"]);
      }
      const checkinMap = new Map<string, Checkin[]>();
      const ratingMap = new Map((ratingsResult.data ?? []).map((rating) => [rating.request_id, rating.stars]));
      for (const row of (checkinsResult.data ?? []) as Array<Checkin & { request_id: string }>) {
        checkinMap.set(row.request_id, [...(checkinMap.get(row.request_id) ?? []), row]);
      }
      if (current !== version.current) return;
      setDogs(dogRows);
      setRequests(requestRows.map((request) => ({
        id: request.id,
        guest: !!request.guest_name,
        neighbourId: request.sitter_id ?? request.id,
        neighbourName: request.guest_name ? request.guest_name + " · WhatsApp" : neighbourMap.get(request.sitter_id) ?? "Neighbour",
        start: request.start,
        end: request.end,
        status: displayStatus(request),
        dogIds: (requestDogsResult.data ?? [])
          .filter((row) => (row as { request_id: string }).request_id === request.id)
          .map((row) => (row as { dog_id: string }).dog_id),
        dogNames: requestDogMap.get(request.id) ?? [],
        checkins: checkinMap.get(request.id) ?? [],
        completedAt: request.completed_at,
        rating: ratingMap.get(request.id) ?? null,
      })));
    } catch (error) {
      if (current !== version.current) return;
      setLoadError(error instanceof Error ? error.message : "Could not load data from Supabase.");
    } finally {
      if (showLoading) setLoading(false);
    }
  }

  function updateDraft(patch: Partial<Draft>) {
    setDraft((current) => ({ ...current, ...patch }));
    setErrors({});
    setActionError("");
  }

  function validateDraft() {
    const nextErrors: Errors = {};
    if (!draft.date || draft.date <= localDateString()) nextErrors.date = "Choose a date in the future.";
    if (!draft.start || !draft.end || draft.end <= draft.start) nextErrors.time = "End time must be after start time.";
    if (draft.dogIds.length === 0) nextErrors.dogs = "Select at least one pet.";
    const careErrors: Record<string, string> = {};
    for (const dogId of draft.dogIds) {
      if (!draft.careDetails[dogId]?.trim()) {
        careErrors[dogId] = "Add care details for this selected pet before continuing.";
      }
    }
    if (Object.keys(careErrors).length > 0) nextErrors.care = careErrors;
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  async function submitDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validateDraft()) return;
    setSavingCareDetails(true);
    setActionError("");
    try {
      const selectedDogs = dogs.filter((dog) => draft.dogIds.includes(dog.id));
      for (const dog of selectedDogs) {
        const careDetails = draft.careDetails[dog.id].trim();
        if (careDetails === dog.careDetails.trim()) continue;
        const response = await fetch("/api/dogs/" + dog.id + "/care", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ careDetails }),
        });
        const result = await response.json() as { error?: string };
        if (!response.ok) throw new Error(result.error ?? "Could not save care details.");
      }
      setDogs((current) => current.map((dog) => draft.dogIds.includes(dog.id)
        ? { ...dog, careDetails: draft.careDetails[dog.id].trim() }
        : dog));
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Please sign in again.");
      const { data: links, error } = await supabase.from("connections")
        .select("inviter_id,invitee_id").eq("status", "accepted")
        .or("inviter_id.eq." + user.id + ",invitee_id.eq." + user.id);
      if (error) throw new Error("Couldn’t load your neighbours. Please try again.");
      const people = await neighboursByDistance(user.id, links.map(row =>
        row.inviter_id === user.id ? row.invitee_id : row.inviter_id));
      setNeighbours(people);
      if (draft.preferredSitterId) {
        const neighbour = people.find((candidate) => candidate.id === draft.preferredSitterId);
        if (neighbour) { await createRequest(neighbour); return; }
      }
      setScreen("neighbours");
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Could not save care details.");
    } finally {
      setSavingCareDetails(false);
    }
  }

  const createGuest: CreateGuest = async (label, contact) => {
    if (savingNeighbourId) return;
    if (!validateDraft()) { setScreen("new"); return; }
    setSavingNeighbourId("guest");
    setActionError("");
    try {
      const { data: id, error } = await supabase.rpc("create_guest_sit", {
        guest_label: label, contact, pets: draft.dogIds,
        starts: new Date(draft.date + "T" + draft.start).toISOString(),
        ends: new Date(draft.date + "T" + draft.end).toISOString(),
      });
      if (error || !id) throw new Error("Could not save request");
      await loadData();
      setSelectedRequestId(id);
      setDraft(emptyDraft);
      setScreen("sent");
    } finally { setSavingNeighbourId(null); }
  };

  async function createRequest(neighbour: Neighbour) {
    if (!validateDraft()) {
      setScreen("new");
      return;
    }
    setSavingNeighbourId(neighbour.id);
    setActionError("");
    try {
      const start = new Date(draft.date + "T" + draft.start + ":00").toISOString();
      const end = new Date(draft.date + "T" + draft.end + ":00").toISOString();
      const response = await fetch("/api/requests", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sitterId: neighbour.id, start, end, dogIds: draft.dogIds }),
      });
      const result = await response.json() as { requestId?: string; error?: string };
      if (!response.ok || !result.requestId) throw new Error(result.error ?? "Could not send this request.");
      const requestId = result.requestId;
      await loadData();
      setSelectedRequestId(requestId);
      setDraft(emptyDraft);
      setScreen("sent");
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Could not send this request.");
    } finally {
      setSavingNeighbourId(null);
    }
  }

  async function rateRequest(requestId: string, stars: number, thanks: string) {
    const response = await fetch("/api/requests/" + requestId + "/rating", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ stars, thanks }),
    });
    const result = await response.json() as { error?: string };
    if (!response.ok) throw new Error(result.error ?? "Could not save your rating.");
    await loadData(false);
  }

  useEffect(() => { window.scrollTo(0, 0); }, [screen]);

  async function cancelRequest(request: RequestSummary) {
    const id = request.id;
    if (request.guest) {
      const { data, error } = await supabase.rpc("revoke_guest_sit", { sit: id });
      await loadData(false);
      if (error || !data) throw new Error("Couldn’t revoke this link. Check the latest status.");
      return;
    }
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error("Please sign in again.");
    const { data, error } = await supabase.from("requests").update({ status: "cancelled" })
      .eq("id", id).eq("requester_id", user.id).eq("status", "pending").select("id").maybeSingle();
    if (error) throw new Error("Couldn’t cancel your request. Please try again.");
    await loadData(false);
    if (!data) throw new Error("This request is no longer pending.");
  }

  function goHome() {
    setActionError("");
    setScreen("home");
  }

  if (loading) return <main className="shell"><div className="content"><p className="loading" role="status">{name ? `Loading ${name}’s pets and requests…` : "Loading your pets and requests…"}</p></div></main>;

  return (
    <main className="shell">
      <div className="content">
        {screen !== "home" && <button className="back-button" onClick={goHome}>← Back home</button>}
        {loadError && <div className="card form-card"><p className="error">{loadError}</p><button className="secondary" onClick={() => void loadData()}>Try again</button></div>}
        {!loadError && screen === "home" && <HomeScreen name={name || "there"} dogs={dogs} requests={requests} onAsk={() => { setDraft({ ...emptyDraft, dogIds: dogs.filter(pet => !pet.name.endsWith(' · Demo')).map(pet => pet.id), careDetails: Object.fromEntries(dogs.map((dog) => [dog.id, dog.careDetails])) }); setScreen("new"); }} onView={(id) => { setSelectedRequestId(id); setScreen("sent"); }} />}
        {!loadError && screen === "new" && <NewRequestScreen dogs={dogs} draft={draft} errors={errors} minDate={minDate} saving={savingCareDetails} actionError={actionError} onChange={updateDraft} onSubmit={submitDraft} />}
        {!loadError && screen === "neighbours" && <NeighbourScreen createGuest={createGuest} petNames={dogs.filter(pet => draft.dogIds.includes(pet.id)).map(pet => pet.name).join(", ")} neighbours={neighbours} requests={requests} draft={draft} savingId={savingNeighbourId} actionError={actionError} onChoose={(neighbour) => void createRequest(neighbour)} onChangeDates={() => { setActionError(""); setScreen("new"); }} />}
        {!loadError && screen === "sent" && selectedRequest && <><SentScreen key={selectedRequest.id} request={selectedRequest} onCancel={() => cancelRequest(selectedRequest)} onHome={goHome} onAskOther={() => { const start = new Date(selectedRequest.start); const end = new Date(selectedRequest.end); setDraft({ date: localDateValue(start), start: localTimeValue(start), end: localTimeValue(end), dogIds: selectedRequest.dogIds, careDetails: Object.fromEntries(dogs.map((dog) => [dog.id, dog.careDetails])) }); setScreen("new"); }} />{selectedRequest.status === "done" && <CompletedSitActions request={selectedRequest} onRate={rateRequest} onAskAgain={() => { setDraft({ ...emptyDraft, dogIds: selectedRequest.dogIds, careDetails: Object.fromEntries(dogs.map((dog) => [dog.id, dog.careDetails])), preferredSitterId: selectedRequest.neighbourId }); setScreen("new"); }} />}</>}
      </div>
    </main>
  );
}

function HomeScreen({ name, dogs, requests, onAsk, onView }: { name: string; dogs: Dog[]; requests: RequestSummary[]; onAsk: () => void; onView: (id: string) => void }) {
  return <>
    <div className="welcome">
      <p className="eyebrow">Your home</p>
      <h1>Hi, {name}!</h1>
      <p>Need a hand with pet care?</p>
      <button className="primary" onClick={onAsk} disabled={!dogs.length}>Ask a neighbour <span aria-hidden="true">→</span></button>
    </div>
    <section className="section"><div className="section-heading"><h2>Your pets</h2><a className="back-button" href="/pets">Manage pets →</a></div>{dogs.length === 0 ? <div className="empty"><strong>No pets yet.</strong><p>Add your first pet before asking a neighbour for help.</p><a className="back-button" href="/pets">Add a pet →</a></div> : <div className="grid dog-grid">{dogs.map((dog) => <article className="card dog-card" key={dog.id}><div className="dog-mark"><span role="img" aria-label={dog.species}>{petIcon(dog.species)}</span></div><h3>{dog.name} <small className="subtle">{dog.species}</small></h3><p className={dog.careDetails ? "subtle" : "field-error"}>{dog.careDetails ? "Care details saved" : "Care details incomplete"}</p></article>)}</div>}</section>
    <section className="section"><div className="section-heading"><h2>Your requests</h2><span className="subtle">{requests.length} total</span></div>{requests.length === 0 ? <div className="empty">No requests yet. When you need help, start with “Ask a neighbour”.</div> : requests.map((request) => <article className="card request-card" key={request.id}><div className="request-meta"><div><p className="request-date">{formatDate(request.start)}</p><p className="request-line">{formatTime(request.start)}–{formatTime(request.end)} · {request.neighbourName}</p><p className="request-line">{request.dogNames.join(", ") || "Selected pets"}</p></div><span className={statusClass(request.status)}>{statusText(request.status)}</span></div><button className="back-button" onClick={() => onView(request.id)}>View details →</button></article>)}</section>
  </>;
}

function NewRequestScreen({ dogs, draft, errors, minDate, saving, actionError, onChange, onSubmit }: { dogs: Dog[]; draft: Draft; errors: Errors; minDate: string; saving: boolean; actionError: string; onChange: (patch: Partial<Draft>) => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void | Promise<void> }) {
  const selectedDogs = dogs.filter((dog) => draft.dogIds.includes(dog.id));
  return <><p className="eyebrow">New request</p><h1>When do you need help?</h1><p className="lede">Pick a date, a time window, and the pets your neighbour will care for.</p><form className="card form-card" onSubmit={onSubmit} noValidate><div className="field"><label htmlFor="date">Date</label><input id="date" type="date" min={minDate} value={draft.date} onChange={(event) => onChange({ date: event.target.value })} aria-invalid={Boolean(errors.date)} />{errors.date && <p className="field-error">{errors.date}</p>}</div><div className="time-grid"><div className="field"><label htmlFor="start">Start time</label><input id="start" type="time" value={draft.start} onChange={(event) => onChange({ start: event.target.value })} aria-invalid={Boolean(errors.time)} /></div><div className="field"><label htmlFor="end">End time</label><input id="end" type="time" value={draft.end} onChange={(event) => onChange({ end: event.target.value })} aria-invalid={Boolean(errors.time)} /></div></div>{errors.time && <p className="field-error">{errors.time}</p>}<fieldset className="field dog-picker"><legend>Pets</legend>{dogs.map((dog) => <label className="dog-option" key={dog.id}><input type="checkbox" checked={draft.dogIds.includes(dog.id)} onChange={(event) => onChange({ dogIds: event.target.checked ? [...draft.dogIds, dog.id] : draft.dogIds.filter((id) => id !== dog.id), careDetails: { ...draft.careDetails, [dog.id]: draft.careDetails[dog.id] ?? dog.careDetails } })} /><span>{petIcon(dog.species)} {dog.name} · {dog.species}</span></label>)}{errors.dogs && <p className="field-error">{errors.dogs}</p>}</fieldset>{selectedDogs.length > 0 && <section className="care-fields"><h2>Care details for selected pets</h2><p className="subtle">Only the pets in this request need care details.</p>{selectedDogs.map((dog) => <div className="field" key={dog.id}><label htmlFor={"care-" + dog.id}>{dog.name}</label><textarea id={"care-" + dog.id} value={draft.careDetails[dog.id] ?? ""} placeholder="Routine, meals, medication, or anything important." onChange={(event) => onChange({ careDetails: { ...draft.careDetails, [dog.id]: event.target.value } })} aria-invalid={Boolean(errors.care?.[dog.id])} />{errors.care?.[dog.id] && <p className="field-error">{errors.care[dog.id]}</p>}</div>)}</section>}{actionError && <p className="error">{actionError}</p>}<button className="primary" type="submit" disabled={saving}>{saving ? "Saving care details…" : "Choose a neighbour"}</button></form></>;
}

function NeighbourScreen({ createGuest, petNames, neighbours, requests, draft, savingId, actionError, onChoose, onChangeDates }: { createGuest: CreateGuest; petNames: string; neighbours: Neighbour[]; requests: RequestSummary[]; draft: Draft; savingId: string | null; actionError: string; onChoose: (neighbour: Neighbour) => void; onChangeDates: () => void }) {
  const start = draft.date && draft.start ? new Date(draft.date + "T" + draft.start + ":00").toISOString() : "";
  const end = draft.date && draft.end ? new Date(draft.date + "T" + draft.end + ":00").toISOString() : "";
  const declinedNeighbourIds = new Set(requests.filter((request) => request.status === "declined" && Date.parse(request.start) === Date.parse(start) && Date.parse(request.end) === Date.parse(end)).map((request) => request.neighbourId));
  const availableNeighbours = neighbours.filter((neighbour) => !declinedNeighbourIds.has(neighbour.id));
  return <><p className="eyebrow">Who can help?</p><h1>Choose a neighbour</h1><button className="secondary" onClick={() => document.getElementById("guest-sitter")?.scrollIntoView({ block: "start" })}>WhatsApp · Saved contacts only ↓</button><p className="lede section">Your connections · In-app requests only, no WhatsApp. Nearest areas first. Distances are straight-line estimates, not walking routes.</p>{availableNeighbours.length === 0 ? <div className="empty"><strong>No in-app neighbours are available for these dates.</strong>{neighbours.length ? <p>Everyone you asked has declined.</p> : <p>Invite a neighbour first. They’ll appear here once they accept.</p>}<a className="primary" href="/connections">Invite a neighbour</a>{" "}<button className="secondary" onClick={onChangeDates}>Change dates</button></div> : <div className="neighbour-list">{availableNeighbours.map((neighbour) => { return <button className="card neighbour-card" key={neighbour.id} onClick={() => onChoose(neighbour)} disabled={Boolean(savingId)}><Avatar name={neighbour.name} photo={neighbour.avatar} /><span className="neighbour-info"><strong>{neighbour.name}</strong><p>{[neighbour.area, distanceLabel(neighbour.km)].filter(Boolean).join(" · ")}</p></span><span className="neighbour-arrow">{savingId === neighbour.id ? "…" : "→"}</span></button>; })}</div>}{actionError && <p className="error">{actionError}</p>}{availableNeighbours.length > 0 && <p className="subtle section">Choosing a neighbour above sends a pending request on Veïns.{availableNeighbours.some(person => person.name.endsWith(" · Demo")) && " Demo profiles cannot reply."}</p>}
    <Contacts createGuest={createGuest} disabled={Boolean(savingId)} request={"Could you look after " + petNames + " on " + formatDate(start) + " from " + formatTime(start) + " to " + formatTime(end) + "? Let me know if that works for you!"} />
  </>;
}

function SentScreen({ request, onHome, onAskOther, onCancel }: { request: RequestSummary; onCancel: () => Promise<void>; onHome: () => void; onAskOther: () => void }) {
  const pending = request.status === "pending";
  const cancelled = request.status === "cancelled";
  return <>
    <p className="eyebrow">Your request</p>
    <h1 aria-live="polite">{pending ? (request.guest ? "Your link is ready." : "Request sent.") : cancelled ? "Request cancelled." : request.status === "declined" ? "Request declined." : statusText(request.status)}</h1>
    {pending && !request.guest && <p className="lede">Waiting for {request.neighbourName} to reply.</p>}
    {cancelled && request.guest && <p className="lede">The link no longer works.</p>}
    {cancelled && !request.guest && <p className="lede">{request.neighbourName} can no longer accept this request.</p>}
    <article className="card sent-card">
      <div className="request-meta">
        <div><h2>{request.neighbourName}</h2><p className="request-line">{formatDate(request.start)} · {formatTime(request.start)}–{formatTime(request.end)}</p></div>
        <span className={statusClass(request.status)}>{statusText(request.status)}</span>
      </div>
      <dl className="detail-list"><div className="detail"><dt>Pets</dt><dd>{request.dogNames.join(", ")}</dd></div></dl>
      {request.guest && (pending || request.status === "accepted") && <>
        <GuestShare id={request.id} pets={request.dogNames.join(", ")}
          when={formatDate(request.start) + " · " + formatTime(request.start) + "–" + formatTime(request.end)} />
        <ConfirmAction label="Cancel sit and revoke link" explanation="Close this link immediately? Tell the sitter in WhatsApp too." onConfirm={onCancel} />
      </>}
      {pending && !request.guest && <ConfirmAction label="Cancel request" explanation={"Cancel this request to " + request.neighbourName + "? This can’t be undone."} onConfirm={onCancel} />}
      {!cancelled && request.status !== "declined" && request.status !== "expired" && <div className="checkins" aria-live="polite"><h2>Check-ins</h2>
        {request.checkins.length === 0 ? <p className="empty">No check-ins yet.</p> : request.checkins.map(checkin =>
          <div className="checkin" key={checkin.id}><p>{checkin.message}</p><time dateTime={checkin.created_at}>{formatDate(checkin.created_at)}</time></div>)}
      </div>}
    </article>
    <div className="button-row section">
      <button className="secondary" onClick={onHome}>Back to home</button>
      {request.status === "declined" && <button className="primary" onClick={onAskOther}>Ask another neighbour</button>}
    </div>
  </>;
}

function CompletedSitActions({ request, onRate, onAskAgain }: { request: RequestSummary; onRate: (id: string, stars: number, thanks: string) => Promise<void>; onAskAgain: () => void }) {
  const [stars, setStars] = useState(5); const [thanks, setThanks] = useState(""); const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); try { await onRate(request.id, stars, thanks); } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save rating."); } }
  return <section className="section"><button className="primary" onClick={onAskAgain}>Ask {request.neighbourName} again</button>{request.rating ? <p className="subtle">You rated this sit {request.rating} / 5.</p> : <form className="card form-card section" onSubmit={submit}><h2>How did it go?</h2><div className="field"><label htmlFor="rating">Rating</label><select id="rating" value={stars} onChange={(event) => setStars(Number(event.target.value))}>{[5,4,3,2,1].map((star) => <option key={star} value={star}>{star} stars</option>)}</select></div><div className="field"><label htmlFor="thanks">Thank-you note</label><textarea id="thanks" value={thanks} maxLength={500} onChange={(event) => setThanks(event.target.value)} placeholder="Thank you for taking such good care." /></div>{error && <p className="error">{error}</p>}<button className="primary">Send thanks</button></form>}</section>;
}
