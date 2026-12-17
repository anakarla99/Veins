"use client";

import { useState, type FormEvent } from "react";
import type { currentProfile } from "../lib/current-profile";
import { supabase } from "../lib/supabase";
import LocationAutocomplete, { type LocationSelection } from "./LocationAutocomplete";

type Props = {
  profile: Awaited<ReturnType<typeof currentProfile>>;
  onboarding?: boolean;
};

export default function ProfileForm({ profile, onboarding = false }: Props) {
  const [name, setName] = useState<string>(profile.name);
  const [area, setArea] = useState<string>(profile.area);
  const [location, setLocation] = useState<LocationSelection | null>(null);
  const [changingArea, setChangingArea] = useState(!profile.area);
  const [busy, setBusy] = useState<"save" | "logout" | null>(null);
  const [error, setError] = useState("");
  const initials = name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase();

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim() || !area.trim()) {
      setError("Enter your name and area to continue.");
      return;
    }
    setBusy("save");
    setError("");
    try {
      // A name-only edit must not erase a previously selected place.
      const place = changingArea ? {
        village_or_area: area.trim(),
        latitude: location?.latitude ?? null,
        longitude: location?.longitude ?? null,
        google_place_id: location?.placeId ?? null,
      } : {};
      const { error } = await supabase.from("profiles")
        .update({ display_name: name.trim(), ...place })
        .eq("id", profile.id).select("id").single();
      if (error) throw error;
      window.location.replace(onboarding ? "/dogs?onboarding=1" : "/owner");
    } catch {
      setError("Your profile wasn’t saved. Check your connection and try again.");
      setBusy(null);
    }
  }

  async function logout() {
    setBusy("logout");
    setError("");
    try {
      const { error } = await supabase.auth.signOut({ scope: "local" });
      if (error) throw error;
      window.location.replace("/sign-in");
    } catch {
      setError("We couldn’t log you out. Please try again.");
      setBusy(null);
    }
  }

  return (
    <main className="shell">
      <div className="content">
        <p className="eyebrow">{onboarding ? "Welcome to Veins" : "Account"}</p>
        <h1>{onboarding ? "Tell neighbours who you are." : "Your profile"}</h1>
        <div className="identity">
          <span className="avatar" aria-hidden="true">{initials || "?"}</span>
          <div><strong>{name.trim() || "Your name"}</strong><p className="subtle">{profile.email}</p></div>
        </div>
        {profile.unavailable ? (
          <div className="empty" role="alert">Your profile couldn’t load. <a href="/profile">Try again</a></div>
        ) : (
          <form className="card form-card" onSubmit={save}>
            <div className="field">
              <label htmlFor="name">Your name</label>
              <input id="name" autoComplete="name" value={name} onChange={event => setName(event.target.value)} maxLength={80} />
            </div>
            <div className="field">
              {changingArea ? <>
                <label htmlFor="village">Village or area</label>
                <LocationAutocomplete value={area}
                  onChange={value => { setArea(value); setLocation(null); }}
                  onPlaceSelected={place => { setArea(place.label); setLocation(place); }} />
                {profile.area && <button className="back-button" type="button" onClick={() => {
                  setArea(profile.area); setChangingArea(false); setLocation(null); setError("");
                }}>Keep current area</button>}
              </> : <>
                <strong>Village or area</strong>
                <div className="area-row">
                  <span>{area}</span>
                  <button type="button" className="back-button" onClick={() => { setArea(""); setChangingArea(true); }}>Change</button>
                </div>
              </>}
              <p className="subtle">Your neighbours can see your name and area. Use a neighbourhood, not a street address.</p>
            </div>
            <button type="submit" className="primary" disabled={!!busy}>
              {busy === "save" ? "Saving…" : onboarding ? "Continue to your dogs" : "Save changes"}
            </button>
          </form>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <button type="button" className="logout secondary" disabled={!!busy} onClick={logout}>
          {busy === "logout" ? "Logging out…" : "Log out"}
        </button>
      </div>
    </main>
  );
}
