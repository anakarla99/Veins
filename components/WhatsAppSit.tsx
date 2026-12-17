"use client";

import { useEffect, useState } from "react";
import type { Contact } from "../lib/contacts";
import { whatsappInvite, type GuestLink } from "../lib/guest";
import { supabase } from "../lib/supabase";

export type CreateGuest = (name: string, contactId: string) => Promise<void>;

export function GuestForm({ contacts, create, disabled }: {
  contacts: Contact[]; create: CreateGuest; disabled: boolean;
}) {
  const [contact, setContact] = useState("");
  const [error, setError] = useState("");
  const whatsapp = contacts.filter(item => item.channel === "WhatsApp");
  const selected = whatsapp.find(item => item.id === contact);

  return <form id="guest-sitter" className="card form-card guest-form" onSubmit={async event => {
    event.preventDefault();
    if (disabled) return;
    if (!selected) return setError("Choose one saved WhatsApp contact.");
    setError("");
    try { await create(selected.name, selected.id); }
    catch { setError("Couldn’t create the link. Check your pets and dates and try again."); }
  }}>
    <p className="eyebrow">WhatsApp · No account needed</p>
    <h2>Ask a guest sitter</h2>
    <p className="subtle">Only someone whose number you saved. They can accept, decline or post check-ins. Nearby neighbours are never notified.</p>
    {!!whatsapp.length && <label className="field">Who will you ask?
      <select value={selected?.id ?? ""} onChange={event => { setContact(event.target.value); setError(""); }}>
        <option value="">Choose one saved contact</option>
        {whatsapp.map(item => <option key={item.id} value={item.id}>{item.name} · +{item.handle}</option>)}
      </select>
    </label>}
    {!whatsapp.length && <p className="empty">No saved WhatsApp numbers. Add a private contact below first.</p>}
    <button className="primary" disabled={disabled || !selected}>Create WhatsApp link</button>
    <p className="subtle">Saves a pending request. You choose when to send it.</p>
    {error && <p className="error" role="alert">{error}</p>}
  </form>;
}

export function GuestShare({ id, pets, when }: { id: string; pets: string; when: string }) {
  const [link, setLink] = useState<GuestLink | null>(null);
  const [phone, setPhone] = useState("");
  const [notice, setNotice] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    async function read() {
      const { data } = await supabase.from("guest_links").select("token,contact_id").eq("request_id", id).maybeSingle();
      if (!data) {
        if (active) setNotice("Link unavailable. It may have expired.");
        return;
      }
      if (data.contact_id) {
        const { data: contact } = await supabase.from("pet_contacts").select("handle")
          .eq("id", data.contact_id).eq("channel", "WhatsApp").maybeSingle();
        if (active) setPhone(contact?.handle ?? "");
      }
      if (active) setLink(data);
    }
    void read();
    return () => { active = false; };
  }, [id, retry]);

  if (!link) return notice
    ? <p role="alert">{notice} <button className="back-button" onClick={() => { setNotice(""); setRetry(retry + 1); }}>Retry</button></p>
    : <p role="status">Preparing link…</p>;

  if (!phone) return <p role="status">This saved WhatsApp number is no longer available. Revoke the link and create a new request to share it.</p>;

  const invite = whatsappInvite(window.location.origin, link.token, pets, when, phone);
  return <section className="guest-share">
    <p>Only send this private link to your chosen contact. Anyone they forward it to could respond. It expires at the end of the sit.</p>
    <a className="primary" target="_blank" rel="noreferrer" href={invite.href}>Open WhatsApp ↗</a>
    <p className="subtle">+{phone} · Review the message and tap Send.</p>

  </section>;
}
