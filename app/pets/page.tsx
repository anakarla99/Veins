"use client";

import { FormEvent, useEffect, useState } from "react";
import { animals, petIcon } from "../../lib/pets";
import { supabase } from "../../lib/supabase";

type Dog = { species: string; id: string; name: string; care_details: string };
const emptyDraft = { species: "", name: "", care_details: "" };

export default function PetsPage() {
  const [dogs, setDogs] = useState<Dog[]>([]);
  const [draft, setDraft] = useState(emptyDraft);
  const [editing, setEditing] = useState<Dog | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function loadDogs() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return setError("Your session has ended. Please sign in again.");
    const { data, error: loadError } = await supabase.from("dogs").select("id,name,species,care_details").eq("owner_id", user.id).order("name");
    if (loadError) setError(loadError.message); else setDogs((data ?? []) as Dog[]);
  }
  useEffect(() => { void loadDogs(); }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = draft.name.trim();
    if (!name) return setError("Give your pet a name.");
    if (!draft.species) return setError("Choose an animal for your pet.");
    setSaving(true); setError("");
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setError("Your session has ended. Please sign in again."); setSaving(false); return; }
    const payload = { name, species: draft.species, care_details: draft.care_details.trim() };
    const result = editing ? await supabase.from("dogs").update(payload).eq("id", editing.id).eq("owner_id", user.id) : await supabase.from("dogs").insert({ ...payload, owner_id: user.id });
    if (result.error) setError(result.error.message); else { setDraft(emptyDraft); setEditing(null); await loadDogs(); }
    setSaving(false);
  }
  async function remove(dog: Dog) {
    if (!window.confirm("Remove " + dog.name + "? This cannot be undone.")) return;
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return setError("Your session has ended. Please sign in again.");
    const { error: removeError } = await supabase.from("dogs").delete().eq("id", dog.id).eq("owner_id", user.id);
    if (removeError) {
      setError(removeError.code === "23503" ? "This pet is linked to a sit and can’t be removed." : "Couldn’t remove this pet.");
    } else {
      if (editing?.id === dog.id) { setEditing(null); setDraft(emptyDraft); }
      await loadDogs();
    }
  }
  function edit(dog: Dog) { window.scrollTo(0, 0); setError(""); setEditing(dog); setDraft({ species: dog.species, name: dog.name, care_details: dog.care_details ?? "" }); }

  return <main className="shell"><div className="content"><p className="eyebrow">Your pets</p><h1>{editing ? "Edit " + editing.name : "Add a pet"}</h1><p className="lede">Care details are optional to save. We will ask for them only when you include that pet in a care request.</p><form className="card form-card" onSubmit={save}><div className="field"><label htmlFor="pet-name">Name</label><input id="pet-name" value={draft.name} maxLength={80} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></div>
    <div className="field">
      <label htmlFor="species">What animal is your pet?</label>
      <select id="species" value={draft.species} onChange={event => setDraft({ ...draft, species: event.target.value })}>
        <option value="">Choose an animal</option>
        {Object.entries(animals).map(([name, icon]) => <option key={name} value={name}>{icon} {name}</option>)}
      </select>
    </div>
    <div className="field"><label htmlFor="care-details">Care details <span className="subtle">(optional)</span></label><textarea id="care-details" value={draft.care_details} maxLength={1000} placeholder="Feeding, routine, medication, and vet contact." onChange={(event) => setDraft({ ...draft, care_details: event.target.value })} /></div>{error && <p className="error">{error}</p>}<div className="button-row"><button className="primary" disabled={saving}>{saving ? "Saving…" : editing ? "Save changes" : "Add pet"}</button>{editing && <button className="secondary" type="button" onClick={() => { setEditing(null); setDraft(emptyDraft); }}>Cancel</button>}</div></form><section className="section"><div className="section-heading"><h2>Your pets</h2><span className="subtle">{dogs.length} total</span></div>{dogs.length === 0 ? <div className="empty"><strong>No pets yet.</strong><p>Add your first pet above before asking a neighbour for help.</p></div> : <div className="grid dog-grid">{dogs.map((dog) => <article className="card dog-card" key={dog.id}><div className="dog-mark"><span role="img" aria-label={dog.species}>{petIcon(dog.species)}</span></div><h3>{dog.name} <small className="subtle">{dog.species}</small></h3><p className={dog.care_details ? "subtle" : "field-error"}>{dog.care_details ? "Care details saved" : "Care details incomplete"}</p><div className="button-row"><button className="back-button" onClick={() => edit(dog)}>Edit</button><button className="back-button" onClick={() => void remove(dog)}>Remove</button></div></article>)}</div>}</section></div></main>;
}
