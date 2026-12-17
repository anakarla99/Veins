"use client";

import { useEffect, useState, type FormEvent } from "react";
import { type Channel, type Contact, messageLink, normalizeHandle } from "../lib/contacts";
import { supabase } from "../lib/supabase";
import { GuestForm, type CreateGuest } from "./WhatsAppSit";
import ConfirmAction from "./ConfirmAction";

const empty: Contact = { id: "", name: "", channel: "WhatsApp", handle: "" };

export default function Contacts({ request, createGuest, disabled = false }: { request?: string; createGuest?: CreateGuest; disabled?: boolean }) {
  const [contacts, setContacts] = useState<Contact[] | null>(null);
  const [draft, setDraft] = useState<Contact | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    supabase.from("pet_contacts").select("id,name,channel,handle").order("name").then(result => {
      if (!active) return;
      if (result.error) setError("Couldn’t load your private contacts.");
      else setContacts(result.data);
    });
    return () => { active = false; };
  }, [retry]);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!draft || busy) return;
    const name = draft.name.trim();
    const handle = normalizeHandle(draft.channel, draft.handle);
    if (!name) return setError("Enter a name.");
    if (!handle) return setError(draft.channel === "WhatsApp"
      ? "Include the country code, e.g. +34 followed by the phone number."
      : "Enter a Telegram username with 5–32 letters, numbers or underscores, starting with a letter.");
    const fields = { name, channel: draft.channel, handle };
    setBusy(true);
    setError("");
    try {
      const table = supabase.from("pet_contacts");
      const change = draft.id ? table.update(fields).eq("id", draft.id) : table.insert(fields);
      const { data, error } = await change.select("id,name,channel,handle").single();
      if (error) return setError(error.code === "23505" ? "This contact is already saved." : "Couldn’t save. Please try again.");
      setContacts(list => [...(list ?? []).filter(item => item.id !== data.id), data].sort((a,b) => a.name.localeCompare(b.name)));
      setDraft(null);
    } finally { setBusy(false); }
  }

  async function remove(id: string) {
    const { error } = await supabase.from("pet_contacts").delete().eq("id", id);
    if (error) throw new Error("Couldn’t remove this contact. Please try again.");
    setContacts(list => list?.filter(item => item.id !== id) ?? []);
    if (draft?.id === id) setDraft(null);
  }

  function edit(person: Contact | null) {
    setError("");
    setDraft(person);
    if (person) requestAnimationFrame(() => document.getElementById("contact-name")?.focus());
  }

  return <section className="section neighbour-list">
    {createGuest && <GuestForm contacts={contacts ?? []} create={createGuest} disabled={disabled} />}
    <h2>{request ? "Message only" : "Private contacts"}</h2>
    <p className="subtle">{request
      ? "Opens a draft with the pets and times. You send it. Replies stay in chat and won’t create a Veïns booking."
      : "Save someone who doesn’t use Veïns. Only you can see these details. Adding a contact sends nothing."}</p>
    {request && typeof window !== "undefined" && <>
      <p className="draft-text">{request}</p>
      <div className="button-row">
        <a className="secondary" target="_blank" rel="noreferrer" href={"https://wa.me/?text=" + encodeURIComponent(request)}>Pick in WhatsApp ↗</a>
        <a className="secondary" target="_blank" rel="noreferrer" href={"https://t.me/share/url?url=" + encodeURIComponent(window.location.origin) + "&text=" + encodeURIComponent(request)}>Pick in Telegram ↗</a>
      </div>
    </>}
    {!contacts && !error && <p role="status">Loading contacts…</p>}
    {contacts && !draft && <button className="secondary" onClick={() => edit(empty)}>+ Add contact</button>}
    {draft && <form className="card form-card" onSubmit={save}>
      <label className="field">Name
        <input id="contact-name" maxLength={80} value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} />
      </label>
      <label className="field">Contact via
        <select value={draft.channel} onChange={e => { setError(""); setDraft({ ...draft, channel: e.target.value as Channel, handle: "" }); }}>
          <option>WhatsApp</option><option>Telegram</option>
        </select>
      </label>
      <label className="field">{draft.channel === "WhatsApp" ? "Phone with country code" : "Telegram username"}
        <input type={draft.channel === "WhatsApp" ? "tel" : "text"} autoCapitalize="none" autoComplete="off"
          placeholder={draft.channel === "WhatsApp" ? "+34 …" : "@username"} maxLength={40}
          value={draft.handle} onChange={e => setDraft({ ...draft, handle: e.target.value })} />
      </label>
      <div className="button-row">
        <button className="primary" disabled={busy}>{busy ? "Saving…" : "Save contact"}</button>
        <button type="button" className="secondary" disabled={busy} onClick={() => edit(null)}>Cancel</button>
      </div>
    </form>}
    {error && <p className="error" role="alert">{error} {!contacts && <button className="back-button" onClick={() => { setError(""); setRetry(retry + 1); }}>Retry</button>}</p>}
    {contacts?.map(person => <ContactCard key={person.id} person={person} request={request}
      edit={() => edit(person)} remove={() => remove(person.id)} />)}
  </section>;
}

function ContactCard({ person, request, edit, remove }: {
  person: Contact; request?: string; edit: () => void; remove: () => Promise<void>;
}) {
  const [template, setTemplate] = useState("Ask for help");
  const messages: Record<string, string> = {
    "Ask for help": "Would you be free to look after my pets? I can send the dates and care notes.",
    "Ask for an update": "How are the pets doing? Could you send a quick update when you have a moment?",
    "Say thanks": "Thank you for taking such good care of my pets!",
  };
  const message = "Hi " + person.name + "! " + (request ?? messages[template]);
  return <article className="card connection">
    <div className="request-meta"><strong>{person.name}</strong><span className="status">{person.channel}</span></div>
    <p className="subtle">{person.channel === "WhatsApp" ? "+" : "@"}{person.handle}</p>
    {!request && <label className="field">Message
      <select value={template} onChange={event => setTemplate(event.target.value)}>
        {Object.keys(messages).map(key => <option key={key}>{key}</option>)}
      </select>
    </label>}
    {!request && <p className="draft-text">{message}</p>}
    <a className="secondary" href={messageLink(person, message)} target="_blank" rel="noreferrer">Open {person.channel} ↗</a>
    {!request && <div className="contact-actions">
      <button className="back-button" onClick={edit}>Edit</button>
      <ConfirmAction label="Remove contact" explanation={"Remove " + person.name + " from your private list?"} onConfirm={remove} />
    </div>}
  </article>;
}
