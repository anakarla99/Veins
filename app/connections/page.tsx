"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Contacts from "../../components/Contacts";
import Avatar from "../../components/Avatar";
import ConfirmAction from "../../components/ConfirmAction";
import { distanceLabel } from "../../lib/distance";
import { neighboursByDistance, type Neighbour } from "../../lib/neighbours";
import { supabase } from "../../lib/supabase";

type Invite = { id: string; created_at: string; invite_token: string };
type Connection = Neighbour & { connectionId: string };

export default function ConnectionsPage() {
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
    <p className="lede">Invite someone to Veïns or save a private WhatsApp or Telegram contact.</p>
    <button className="primary" onClick={createInvite} disabled={creating}>{creating ? "Creating…" : "Create invite link"}</button>
    {error && <p className="error" role="alert">{error} <button className="back-button" onClick={refresh}>Retry</button></p>}
    {!people && !error && <p role="status">Loading neighbours…</p>}
    {invites.length > 0 && <section className="section neighbour-list">
      <button className="back-button" aria-expanded={showInvites} onClick={() => setShowInvites(!showInvites)}>{showInvites ? "Hide" : "Show"} unused invites ({invites.length})</button>
      {showInvites && invites.map(invite => <InviteCard key={invite.id} invite={invite} revoke={() => remove(invite.id, "pending")} />)}
    </section>}
    <Contacts />
    {people && <section className="section neighbour-list">
      <h2>On Veïns · {people.length}</h2>
      {people.length === 0 ? <p className="empty">When someone accepts your invite, they’ll appear here.</p>
        : <p className="subtle">Straight-line estimates between areas. Both neighbours need to select an area from the <a href="/profile">profile</a> suggestions.</p>}
      {people.map(person => <article key={person.connectionId} className="card connection">
        <div className="person">
          <Avatar name={person.name} photo={person.avatar} />
          <div><h3>{person.name}</h3><span className="subtle">{[person.area, distanceLabel(person.km)].filter(Boolean).join(" · ")}</span></div>
        </div>
        <ConfirmAction label="Remove neighbour" explanation={"Disconnect from " + person.name + "? Existing requests stay in place. You’ll need a new invite to reconnect."}
          onConfirm={() => remove(person.connectionId, "accepted")} />
      </article>)}
    </section>}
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
      <a className="primary" href={"https://wa.me/?text=" + encodeURIComponent("Join me on Veins for pet care: " + link)} target="_blank" rel="noreferrer">WhatsApp</a>
      <a className="secondary" href={"https://t.me/share/url?url=" + encodeURIComponent(link) + "&text=" + encodeURIComponent("Join me on Veïns for pet care. This invite works once.")} target="_blank" rel="noreferrer">Telegram</a>
    </div>
    {notice && <p role="status">{notice}</p>}
    <ConfirmAction label="Revoke link" explanation="Anyone with this link will no longer be able to use it." onConfirm={revoke} />
  </article>;
}
