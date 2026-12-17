"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Nearby, { type LocalNeighbour } from "../../components/Nearby";
import { type Contact, messageLink } from "../../lib/contacts";
import Contacts from "../../components/Contacts";
import Avatar from "../../components/Avatar";
import ConfirmAction from "../../components/ConfirmAction";
import { distanceLabel } from "../../lib/distance";
import { neighboursByDistance, type Neighbour } from "../../lib/neighbours";
import { supabase } from "../../lib/supabase";

type Invite = { id: string; created_at: string; invite_token: string };
type Connection = Neighbour & { connectionId: string };

export default function ConnectionsPage() {
  const [tab, setTab] = useState<"Nearby" | "Connections" | "Private contacts">("Nearby");
  const [local, setLocal] = useState<{ people: LocalNeighbour[]; located: boolean; visible: boolean } | null>(null);
  const [people, setPeople] = useState<Connection[] | null>(null);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [error, setError] = useState("");
  const [showInvites, setShowInvites] = useState(false);
  const [creating, setCreating] = useState(false);
  const version = useRef(0);

  const refresh = useCallback(async () => {
    const current = ++version.current;
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error();
      const [profile, nearby] = await Promise.all([
        supabase.from("profiles").select("latitude,longitude,discoverable").eq("id", user.id).single(),
        supabase.rpc("nearby_neighbours"),
      ]);
      if (current !== version.current) return;
      if (profile.error || nearby.error) throw new Error();
      setLocal({
        people: nearby.data,
        located: profile.data.latitude != null && profile.data.longitude != null,
        visible: profile.data.discoverable,
      });
      const { data, error } = await supabase.from("connections")
        .select("id,inviter_id,invitee_id,status,created_at,invite_token")
        .or("inviter_id.eq." + user.id + ",invitee_id.eq." + user.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      const links = new Map<string, string>();
      for (const row of data) {
        if (row.status === "accepted") links.set(row.inviter_id === user.id ? row.invitee_id : row.inviter_id, row.id);
      }
      const neighbours = await neighboursByDistance(user.id, [...links.keys()]);
      if (current !== version.current) return;
      setPeople(neighbours.map(person => ({ ...person, connectionId: links.get(person.id)! })));
      setInvites(data.filter(row => row.status === "pending"));
      setError("");
    } catch {
      if (current === version.current) setError("Couldn’t load your neighbours. Please try again.");
    }
  }, []);

  useEffect(() => {
    void refresh();
    const update = () => { if (!document.hidden) void refresh(); };
    window.addEventListener("focus", update);
    const timer = window.setInterval(update, 30000);
    return () => { version.current++; window.removeEventListener("focus", update); window.clearInterval(timer); };
  }, [refresh]);

  async function createInvite() {
    setCreating(true);
    setError("");
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error();
      const { error } = await supabase.from("connections").insert({ inviter_id: user.id });
      if (error) throw error;
      setShowInvites(true);
      await refresh();
    } catch {
      setError("Couldn’t create an invite. Please try again.");
    } finally {
      setCreating(false);
    }
  }

  async function remove(id: string, status: "accepted" | "pending") {
    const { data, error } = await supabase.from("connections").delete()
      .eq("id", id).eq("status", status).select("id").maybeSingle();
    if (error) throw new Error("Couldn’t remove this connection. Try again.");
    await refresh();
    if (!data) setError("This connection has already changed. Check the updated list.");
  }

  return <main className="shell"><div className="content">
    <p className="eyebrow">Your network</p>
    <h1>Neighbours</h1>
    <div className="network-nav" role="group" aria-label="Neighbour lists">
      {(["Nearby", "Connections", "Private contacts"] as const).map(item =>
        <button key={item} aria-pressed={tab === item} onClick={() => setTab(item)}>{item}</button>)}
    </div>
    {error && <p className="error" role="alert">{error} <button className="back-button" onClick={refresh}>Retry</button></p>}
    {tab === "Nearby" && (local ? <Nearby {...local} refresh={refresh} /> : !error && <p role="status">Finding neighbours…</p>)}
    {tab === "Private contacts" && <Contacts />}
    {tab === "Connections" && <>
    <p className="lede section">Ask a connection for pet care in Veïns, or invite someone you already know.</p>
    <button className="primary" onClick={createInvite} disabled={creating}>{creating ? "Creating…" : "Create invite link"}</button>
    {!people && !error && <p role="status">Loading neighbours…</p>}
    {invites.length > 0 && <section className="section neighbour-list">
      <button className="back-button" aria-expanded={showInvites} onClick={() => setShowInvites(!showInvites)}>{showInvites ? "Hide" : "Show"} unused invites ({invites.length})</button>
      {showInvites && invites.map(invite => <InviteCard key={invite.id} invite={invite} revoke={() => remove(invite.id, "pending")} />)}
    </section>}
    {people && <section className="section neighbour-list">
      <h2>On Veïns · {people.length}</h2>
      {people.length === 0 ? <p className="empty">When someone accepts your invite, they’ll appear here.</p>
        : <p className="subtle">Straight-line estimates between areas. Both neighbours need to select an area from the <a href="/profile">profile</a> suggestions.</p>}
      {people.map(person => <article key={person.connectionId} className="card connection">
        <div className="person">
          <Avatar name={person.name} photo={person.avatar} />
          <div><h3>{person.name}</h3><span className="subtle">{[person.area, distanceLabel(person.km)].filter(Boolean).join(" · ")}</span></div>
        </div>
        <ConfirmAction label="Remove neighbour" explanation={"Disconnect from " + person.name + "? Existing requests stay in place. You’ll need to connect again to make new requests."}
          onConfirm={() => remove(person.connectionId, "accepted")} />
      </article>)}
    </section>}
    </>}
  </div></main>;
}

function InviteCard({ invite, revoke }: { invite: Invite; revoke: () => Promise<void> }) {
  const [notice, setNotice] = useState("");
  const link = window.location.origin + "/invite/" + invite.invite_token;
  async function copy() {
    try { await navigator.clipboard.writeText(link); setNotice("Link copied."); }
    catch { setNotice("Select the link and copy it manually."); }
  }
  return <article className="card connection">
    <label className="field"><span>Invite link · {new Date(invite.created_at).toLocaleString()}</span>
      <input readOnly value={link} onFocus={event => event.currentTarget.select()} />
    </label>
    <div className="button-row">
      <button className="secondary" onClick={copy}>Copy link</button>
      <a className="secondary" href={"https://t.me/share/url?url=" + encodeURIComponent(link) + "&text=" + encodeURIComponent("Join me on Veïns for pet care. This invite works once.")} target="_blank" rel="noreferrer">Telegram</a>
    </div>
    <SavedInvite link={link} />
    {notice && <p role="status">{notice}</p>}
    <ConfirmAction label="Revoke link" explanation="Anyone with this link will no longer be able to use it." onConfirm={revoke} />
  </article>;
}

function SavedInvite({ link }: { link: string }) {
  const [people, setPeople] = useState<Contact[] | null>(null);
  const [selected, setSelected] = useState("");
  const [error, setError] = useState(false);
  async function choose() {
    const result = await supabase.from("pet_contacts").select("id,name,channel,handle")
      .eq("channel", "WhatsApp").order("name");
    setError(!!result.error);
    setPeople(result.data);
  }
  const person = people?.find(item => item.id === selected);
  if (!people) return <button className="back-button" onClick={choose}>
    {error ? "Retry loading saved contacts" : "Invite a saved WhatsApp contact"}
  </button>;
  if (!people.length) return <p className="subtle">Save a WhatsApp number in Private contacts first.</p>;
  return <>
    <label className="field">Your saved WhatsApp contacts
      <select value={selected} onChange={event => setSelected(event.target.value)}>
        <option value="">Choose one contact</option>
        {people.map(p => <option key={p.id} value={p.id}>{p.name} · +{p.handle}</option>)}
      </select>
    </label>
    {person && <a className="primary" href={messageLink(person, "Join me on Veïns for pet care: " + link)}
      target="_blank" rel="noreferrer">Open WhatsApp for {person.name} ↗</a>}
  </>;
}
