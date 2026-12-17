"use client";

import { useState } from "react";
import { supabase } from "../lib/supabase";

export type LocalNeighbour = {
  person: string;
  first_name: string;
  distance_band: string;
  relation: "incoming" | "sent" | "nearby";
};

export default function Nearby({ people, located, visible, refresh }: {
  people: LocalNeighbour[]; located: boolean; visible: boolean; refresh: () => Promise<void>;
}) {
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");

  async function respond(person: LocalNeighbour, choice: "ask" | "accept" | "decline" | "withdraw") {
    if (busy) return;
    setBusy(person.person);
    setNotice("");
    try {
      const { error } = await supabase.rpc("neighbour_intro", { person_id: person.person, choice });
      if (error) setNotice("That invitation may have changed. Check the list and try again.");
      else setNotice({
        ask: "Connection request sent in Veïns.",
        accept: "Connected. You can now ask each other for pet care in Veïns.",
        decline: "Connection request declined.",
        withdraw: "Connection request withdrawn.",
      }[choice]);
      await refresh();
    } finally { setBusy(""); }
  }

  return <section className="section neighbour-list">
    <h2>Nearby neighbours</h2>
    <p className="subtle">Connect inside Veïns. Phone numbers and email addresses stay private, even after you connect.</p>
    {!located ? <div className="empty">
      <strong>Choose an area to find neighbours.</strong>
      <p>Pick a neighbourhood from the suggestions, not your street address.</p>
      <a href="/profile">Set my area →</a>
    </div> : <>
      <p className="subtle">{visible ? "You’re visible nearby." : "You’re hidden from nearby searches."} <a href="/profile">Profile settings →</a></p>
      {people.length === 0 ? <p className="empty">No new neighbours within 15 km have opted in yet. You can still invite someone you know under Connections.</p>
        : <p className="subtle">Requests share your first name and a distance range. Connecting shares your profile name, area and photo. Only accept people you trust.</p>}
      {people.map(person => <article key={person.person} className="card connection">
        <div className="request-meta"><strong>{person.first_name}</strong><span className="subtle">{person.distance_band}</span></div>
        {person.relation === "incoming" ? <>
          <p>Would like to connect on Veïns.</p>
          <div className="button-row">
            <button disabled={!!busy} className="primary" onClick={() => respond(person, "accept")}>Accept</button>
            <button disabled={!!busy} className="secondary" onClick={() => respond(person, "decline")}>Decline</button>
          </div>
        </> : person.relation === "sent" ? <div className="area-row">
          <span>Request sent</span>
          <button className="back-button" disabled={!!busy} onClick={() => respond(person, "withdraw")}>Withdraw</button>
        </div> : <button disabled={!!busy} className="secondary" onClick={() => respond(person, "ask")}>
          {busy === person.person ? "Sending…" : "Connect on Veïns"}
        </button>}
      </article>)}
    </>}
    {notice && <p role="status">{notice}</p>}
  </section>;
}
