"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import LocationAutocomplete, { type LocationSelection } from "../components/LocationAutocomplete";
import { supabase } from "../lib/supabase";

type Screen = "home" | "new" | "neighbours" | "sent";
type Dog = { id: string; name: string; careDetails: string };
type Neighbour = { id: string; name: string };
type Checkin = { id: string; message: string; created_at: string };
type RequestSummary = {
  id: string;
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

const NEIGHBOUR_DETAILS: Record<string, { distance: string; trust: string }> = {};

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
  if (status === "pending") return "Sent · waiting for reply";
  if (status === "accepted") return "Confirmed";
  if (status === "declined") return "Declined";
  if (status === "done" || status === "completed") return "Completed";
  return status;
}

function statusClass(status: string) {
  return "status " + status;
}

export default function Home() {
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
  const [minDate, setMinDate] = useState("");
  const [profile, setProfile] = useState<{ display_name: string; village_or_area: string | null } | null>(null);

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
      setScreen("neighbours");
    }
  }, []);

  useEffect(() => {
    if (screen === "new" || screen === "neighbours") return;
    const timer = window.setInterval(() => void loadData(false), 5000);
    return () => window.clearInterval(timer);
  }, [screen]);

  async function loadData(showLoading = true) {
    if (showLoading) setLoading(true);
    setLoadError("");
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Your session has ended. Please sign in again.");
      const [dogsResult, neighboursResult, requestsResult, profileResult] = await Promise.all([
        supabase.from("dogs").select("id,name,care_details").eq("owner_id", user.id).order("name"),
        supabase.from("connections").select("inviter_id,invitee_id").eq("status", "accepted").or("inviter_id.eq." + user.id + ",invitee_id.eq." + user.id),
        supabase.from("requests").select("id,sitter_id,start,end,status,completed_at").eq("requester_id", user.id).order("start", { ascending: false }),
        supabase.from("profiles").select("display_name,village_or_area").eq("id", user.id).single(),
      ]);
      if (dogsResult.error) throw dogsResult.error;
      if (neighboursResult.error) throw neighboursResult.error;
      if (requestsResult.error) throw requestsResult.error;
      if (profileResult.error) throw profileResult.error;

      const connectionRows = (neighboursResult.data ?? []) as Array<{ inviter_id: string; invitee_id: string }>;
      const neighbourIds = connectionRows.map((connection) => connection.inviter_id === user.id ? connection.invitee_id : connection.inviter_id);
      const neighbourProfilesResult = neighbourIds.length
        ? await supabase.from("visible_profiles").select("id,display_name").in("id", neighbourIds).order("display_name")
        : { data: [], error: null };
      if (neighbourProfilesResult.error) throw neighbourProfilesResult.error;
      const dogRows = (dogsResult.data ?? []).map((row) => {
        const dog = row as { id: string; name: string; care_details?: string | null };
        return { id: dog.id, name: dog.name, careDetails: dog.care_details ?? "" };
      });
      const neighbourRows = (neighbourProfilesResult.data ?? []).map((row) => ({ id: row.id, name: row.display_name })) as Neighbour[];
      const requestRows = (requestsResult.data ?? []) as Array<{ id: string; sitter_id: string; start: string; end: string; status: string; completed_at: string | null }>;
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
        requestDogMap.set(row.request_id, [...(requestDogMap.get(row.request_id) ?? []), dogMap.get(row.dog_id) ?? "Dog"]);
      }
      const checkinMap = new Map<string, Checkin[]>();
      const ratingMap = new Map((ratingsResult.data ?? []).map((rating) => [rating.request_id, rating.stars]));
      for (const row of (checkinsResult.data ?? []) as Array<Checkin & { request_id: string }>) {
        checkinMap.set(row.request_id, [...(checkinMap.get(row.request_id) ?? []), row]);
      }
      setDogs(dogRows);
      setProfile(profileResult.data);
      setNeighbours(neighbourRows);
      setRequests(requestRows.map((request) => ({
        id: request.id,
        neighbourId: request.sitter_id,
        neighbourName: neighbourMap.get(request.sitter_id) ?? "Neighbour",
        start: request.start,
        end: request.end,
        status: request.status,
        dogIds: (requestDogsResult.data ?? [])
          .filter((row) => (row as { request_id: string }).request_id === request.id)
          .map((row) => (row as { dog_id: string }).dog_id),
        dogNames: requestDogMap.get(request.id) ?? [],
        checkins: checkinMap.get(request.id) ?? [],
        completedAt: request.completed_at,
        rating: ratingMap.get(request.id) ?? null,
      })));
    } catch (error) {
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
    if (draft.dogIds.length === 0) nextErrors.dogs = "Select at least one dog.";
    const careErrors: Record<string, string> = {};
    for (const dogId of draft.dogIds) {
      if (!draft.careDetails[dogId]?.trim()) {
        careErrors[dogId] = "Add care details for this selected dog before continuing.";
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
      if (draft.preferredSitterId) {
        const neighbour = neighbours.find((candidate) => candidate.id === draft.preferredSitterId);
        if (neighbour) { await createRequest(neighbour); return; }
      }
      setScreen("neighbours");
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Could not save care details.");
    } finally {
      setSavingCareDetails(false);
    }
  }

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

  function goHome() {
    setActionError("");
    setScreen("home");
  }

  if (loading) return <main className="shell"><div className="content"><p className="loading">Loading Pere’s dogs and requests…</p></div></main>;
  if (profile && !profile.village_or_area) return <Onboarding profile={profile} onComplete={() => void loadData()} />;

  return (
    <main className="shell">
      <div className="content">
        <div className="topbar"><span className="brand">veins</span>{screen !== "home" ? <button className="back-button" onClick={goHome}>← Back home</button> : <a className="back-button" href="/connections">Invite a neighbour →</a>}</div>
        {loadError && <div className="card form-card"><p className="error">{loadError}</p><button className="secondary" onClick={() => void loadData()}>Try again</button></div>}
        {!loadError && screen === "home" && <HomeScreen name={profile?.display_name ?? "there"} dogs={dogs} requests={requests} onAsk={() => { setDraft({ ...emptyDraft, dogIds: dogs.map((dog) => dog.id), careDetails: Object.fromEntries(dogs.map((dog) => [dog.id, dog.careDetails])) }); setScreen("new"); }} onView={(id) => { setSelectedRequestId(id); setScreen("sent"); }} />}
        {!loadError && screen === "new" && <NewRequestScreen dogs={dogs} draft={draft} errors={errors} minDate={minDate} saving={savingCareDetails} actionError={actionError} onChange={updateDraft} onSubmit={submitDraft} />}
        {!loadError && screen === "neighbours" && <NeighbourScreen neighbours={neighbours} requests={requests} draft={draft} savingId={savingNeighbourId} actionError={actionError} onChoose={(neighbour) => void createRequest(neighbour)} onChangeDates={() => { setActionError(""); setScreen("new"); }} />}
        {!loadError && screen === "sent" && selectedRequest && <><SentScreen request={selectedRequest} onHome={goHome} onAskOther={() => { const start = new Date(selectedRequest.start); const end = new Date(selectedRequest.end); setDraft({ date: localDateValue(start), start: localTimeValue(start), end: localTimeValue(end), dogIds: selectedRequest.dogIds, careDetails: Object.fromEntries(dogs.map((dog) => [dog.id, dog.careDetails])) }); setScreen("new"); }} />{selectedRequest.status === "done" && <CompletedSitActions request={selectedRequest} onRate={rateRequest} onAskAgain={() => { setDraft({ ...emptyDraft, dogIds: dogs.map((dog) => dog.id), careDetails: Object.fromEntries(dogs.map((dog) => [dog.id, dog.careDetails])), preferredSitterId: selectedRequest.neighbourId }); setScreen("new"); }} />}</>}
      </div>
    </main>
  );
}

function Onboarding({ profile, onComplete }: { profile: { display_name: string }; onComplete: () => void }) {
  const [name, setName] = useState(profile.display_name);
  const [village, setVillage] = useState("");
  const [location, setLocation] = useState<LocationSelection | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim() || !village.trim()) { setError("Add your name and village to continue."); return; }
    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setError("Your session has ended. Please sign in again."); setSaving(false); return; }
    const { error: updateError } = await supabase.from("profiles").update({
      display_name: name.trim(),
      village_or_area: village.trim(),
      latitude: location?.latitude ?? null,
      longitude: location?.longitude ?? null,
      google_place_id: location?.placeId || null,
    }).eq("id", user.id);
    if (updateError) { setError(updateError.message); setSaving(false); return; }
    window.location.assign("/dogs?onboarding=1");
  }
  return <main className="shell"><div className="content"><p className="eyebrow">Welcome to veins</p><h1>Tell neighbours who you are.</h1><p className="lede">Start with the basics, then add the dogs you may need help with.</p><form className="card form-card" onSubmit={save}><div className="field"><label htmlFor="name">Your name</label><input id="name" value={name} onChange={(event) => setName(event.target.value)} maxLength={80} /></div><div className="field"><label htmlFor="village">Village or area</label><LocationAutocomplete value={village} onChange={(value) => { setVillage(value); setLocation(null); }} onPlaceSelected={(selection) => { setVillage(selection.label); setLocation(selection); }} /></div>{error && <p className="error">{error}</p>}<button className="primary" disabled={saving}>{saving ? "Saving…" : "Continue to your dogs"}</button></form></div></main>;
}

function HomeScreen({ name, dogs, requests, onAsk, onView }: { name: string; dogs: Dog[]; requests: RequestSummary[]; onAsk: () => void; onView: (id: string) => void }) {
  return <>
    <p className="eyebrow">Owner home</p>
    <h1>Good morning, {name}.</h1>
    <p className="lede">Keep your dogs and care details ready, then ask a trusted neighbour when you need a hand.</p>
    <div className="button-row"><button className="primary" onClick={onAsk} disabled={dogs.length === 0}>Ask a neighbour</button><a className="secondary" href="/dogs">Manage dogs</a><a className="secondary" href="/connections">Invite a neighbour</a><a className="secondary" href="/history">History</a></div>
    <section className="section"><div className="section-heading"><h2>Your dogs</h2><span className="subtle">{dogs.length} dogs</span></div>{dogs.length === 0 ? <div className="empty"><strong>No dogs yet.</strong><p>Add your first dog before asking a neighbour for help.</p><a className="back-button" href="/dogs">Add a dog →</a></div> : <div className="grid dog-grid">{dogs.map((dog) => <article className="card dog-card" key={dog.id}><div className="dog-mark">{dog.name[0]}</div><h3>{dog.name}</h3><p className={dog.careDetails ? "subtle" : "field-error"}>{dog.careDetails ? "Care details saved" : "Care details incomplete"}</p></article>)}</div>}</section>
    <section className="section"><div className="section-heading"><h2>Your requests</h2><span className="subtle">{requests.length} total</span></div>{requests.length === 0 ? <div className="empty">No requests yet. When you need help, start with “Ask a neighbour”.</div> : requests.map((request) => <article className="card request-card" key={request.id}><div className="request-meta"><div><p className="request-date">{formatDate(request.start)}</p><p className="request-line">{formatTime(request.start)}–{formatTime(request.end)} · {request.neighbourName}</p><p className="request-line">{request.dogNames.join(", ") || "Selected dogs"}</p></div><span className={statusClass(request.status)}>{statusText(request.status)}</span></div><button className="back-button" onClick={() => onView(request.id)}>View details →</button></article>)}</section>
  </>;
}

function NewRequestScreen({ dogs, draft, errors, minDate, saving, actionError, onChange, onSubmit }: { dogs: Dog[]; draft: Draft; errors: Errors; minDate: string; saving: boolean; actionError: string; onChange: (patch: Partial<Draft>) => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void | Promise<void> }) {
  const selectedDogs = dogs.filter((dog) => draft.dogIds.includes(dog.id));
  return <><p className="eyebrow">New request</p><h1>When do you need help?</h1><p className="lede">Pick a date, a time window, and the dogs your neighbour will care for.</p><form className="card form-card" onSubmit={onSubmit} noValidate><div className="field"><label htmlFor="date">Date</label><input id="date" type="date" min={minDate} value={draft.date} onChange={(event) => onChange({ date: event.target.value })} aria-invalid={Boolean(errors.date)} />{errors.date && <p className="field-error">{errors.date}</p>}</div><div className="time-grid"><div className="field"><label htmlFor="start">Start time</label><input id="start" type="time" value={draft.start} onChange={(event) => onChange({ start: event.target.value })} aria-invalid={Boolean(errors.time)} /></div><div className="field"><label htmlFor="end">End time</label><input id="end" type="time" value={draft.end} onChange={(event) => onChange({ end: event.target.value })} aria-invalid={Boolean(errors.time)} /></div></div>{errors.time && <p className="field-error">{errors.time}</p>}<fieldset className="field dog-picker"><legend>Dogs</legend>{dogs.map((dog) => <label className="dog-option" key={dog.id}><input type="checkbox" checked={draft.dogIds.includes(dog.id)} onChange={(event) => onChange({ dogIds: event.target.checked ? [...draft.dogIds, dog.id] : draft.dogIds.filter((id) => id !== dog.id), careDetails: { ...draft.careDetails, [dog.id]: draft.careDetails[dog.id] ?? dog.careDetails } })} /><span>{dog.name}</span></label>)}{errors.dogs && <p className="field-error">{errors.dogs}</p>}</fieldset>{selectedDogs.length > 0 && <section className="care-fields"><h2>Care details for selected dogs</h2><p className="subtle">Only the dogs in this request need care details.</p>{selectedDogs.map((dog) => <div className="field" key={dog.id}><label htmlFor={"care-" + dog.id}>{dog.name}</label><textarea id={"care-" + dog.id} value={draft.careDetails[dog.id] ?? ""} placeholder="Walks, meals, medication, or anything important." onChange={(event) => onChange({ careDetails: { ...draft.careDetails, [dog.id]: event.target.value } })} aria-invalid={Boolean(errors.care?.[dog.id])} />{errors.care?.[dog.id] && <p className="field-error">{errors.care[dog.id]}</p>}</div>)}</section>}{actionError && <p className="error">{actionError}</p>}<button className="primary" type="submit" disabled={saving}>{saving ? "Saving care details…" : "Choose a neighbour"}</button></form></>;
}

function NeighbourScreen({ neighbours, requests, draft, savingId, actionError, onChoose, onChangeDates }: { neighbours: Neighbour[]; requests: RequestSummary[]; draft: Draft; savingId: string | null; actionError: string; onChoose: (neighbour: Neighbour) => void; onChangeDates: () => void }) {
  const start = draft.date && draft.start ? new Date(draft.date + "T" + draft.start + ":00").toISOString() : "";
  const end = draft.date && draft.end ? new Date(draft.date + "T" + draft.end + ":00").toISOString() : "";
  const declinedNeighbourIds = new Set(requests.filter((request) => request.status === "declined" && request.start === start && request.end === end).map((request) => request.neighbourId));
  const availableNeighbours = neighbours.filter((neighbour) => !declinedNeighbourIds.has(neighbour.id));
  return <><p className="eyebrow">Who can help?</p><h1>Choose a neighbour</h1><p className="lede">These neighbours are nearby and already trusted by the community.</p>{availableNeighbours.length === 0 ? <div className="empty"><strong>No neighbours are available for these dates.</strong><p>Everyone in the list has declined, or there are no neighbours to ask yet.</p><button className="secondary" onClick={onChangeDates}>Change dates</button></div> : <div className="neighbour-list">{availableNeighbours.map((neighbour) => { const details = NEIGHBOUR_DETAILS[neighbour.id] ?? { distance: "Nearby", trust: "Recommended by 3 neighbours" }; return <button className="card neighbour-card" key={neighbour.id} onClick={() => onChoose(neighbour)} disabled={Boolean(savingId)}><span className="neighbour-info"><strong>{neighbour.name}</strong><p>{details.distance}</p><p>{details.trust}</p></span><span className="neighbour-arrow">{savingId === neighbour.id ? "…" : "→"}</span></button>; })}</div>}{actionError && <p className="error">{actionError}</p>}{availableNeighbours.length > 0 && <p className="subtle section">Choosing a neighbour sends a pending request with the selected dogs.</p>}</>;
}

function SentScreen({ request, onHome, onAskOther }: { request: RequestSummary; onHome: () => void; onAskOther: () => void }) {
  return <><p className="eyebrow">Confirmed / sent</p><h1>{request.status === "declined" ? "Request declined." : "Request sent."}</h1><p className="lede">{request.neighbourName} has your request. You can come back here to see any check-ins.</p><article className="card sent-card"><div className="request-meta"><div><h2>{request.neighbourName}</h2><p className="request-line">{formatDate(request.start)} · {formatTime(request.start)}–{formatTime(request.end)}</p></div><span className={statusClass(request.status)}>{statusText(request.status)}</span></div><dl className="detail-list"><div className="detail"><dt>Dogs</dt><dd>{request.dogNames.join(", ")}</dd></div><div className="detail"><dt>Neighbour</dt><dd>{request.neighbourName}</dd></div></dl><div className="checkins"><h2>Check-ins</h2>{request.checkins.length === 0 ? <p className="empty">No check-ins yet.</p> : request.checkins.map((checkin) => <div className="checkin" key={checkin.id}><p>{checkin.message}</p><time dateTime={checkin.created_at}>{formatDate(checkin.created_at)}</time></div>)}</div></article><div className="button-row section"><button className="secondary" onClick={onHome}>Back to home</button>{request.status === "declined" && <button className="primary" onClick={onAskOther}>Ask another neighbour</button>}</div></>;
}

function CompletedSitActions({ request, onRate, onAskAgain }: { request: RequestSummary; onRate: (id: string, stars: number, thanks: string) => Promise<void>; onAskAgain: () => void }) {
  const [stars, setStars] = useState(5); const [thanks, setThanks] = useState(""); const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); try { await onRate(request.id, stars, thanks); } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save rating."); } }
  return <section className="section"><button className="primary" onClick={onAskAgain}>Ask {request.neighbourName} again</button>{request.rating ? <p className="subtle">You rated this sit {request.rating} / 5.</p> : <form className="card form-card section" onSubmit={submit}><h2>How did it go?</h2><div className="field"><label htmlFor="rating">Rating</label><select id="rating" value={stars} onChange={(event) => setStars(Number(event.target.value))}>{[5,4,3,2,1].map((star) => <option key={star} value={star}>{star} stars</option>)}</select></div><div className="field"><label htmlFor="thanks">Thank-you note</label><textarea id="thanks" value={thanks} maxLength={500} onChange={(event) => setThanks(event.target.value)} placeholder="Thank you for taking such good care." /></div>{error && <p className="error">{error}</p>}<button className="primary">Send thanks</button></form>}</section>;
}
