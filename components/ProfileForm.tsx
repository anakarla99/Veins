"use client";

import { useState, type FormEvent } from "react";
import type { currentProfile } from "../lib/current-profile";
import { supabase } from "../lib/supabase";
import Avatar from "./Avatar";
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
  const [busy, setBusy] = useState<"save" | "photo" | "logout" | null>(null);
  const [error, setError] = useState("");
  const [discoverable, setDiscoverable] = useState(profile.discoverable);
  const located = changingArea ? !!location : profile.located;
  const [avatar, setAvatar] = useState<string | null>(profile.avatar);

  async function pickPhoto(file: File) {
    setError("");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 8 * 1024 * 1024) {
      setError("Choose a JPG, PNG or WebP up to 8 MB.");
      return;
    }
    setBusy("photo");
    try {
      const bitmap = await createImageBitmap(file);
      try {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 160;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error();
        const size = Math.min(bitmap.width, bitmap.height);
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, 160, 160);
        ctx.drawImage(bitmap, (bitmap.width - size) / 2, (bitmap.height - size) / 2, size, size, 0, 0, 160, 160);
        const photo = canvas.toDataURL("image/jpeg", 0.8);
        if (!photo.startsWith("data:image/jpeg;base64,") || photo.length > 65536) throw new Error();
        setAvatar(photo);
      } finally {
        bitmap.close();
      }
    } catch {
      setError("Couldn’t read this photo. Try a different picture.");
    } finally {
      setBusy(null);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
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
        .update({ display_name: name.trim(), discoverable: located && discoverable, ...(avatar !== profile.avatar ? { avatar } : {}), ...place })
        .eq("id", profile.id).select("id").single();
      if (error) throw error;
      window.location.replace(onboarding ? "/pets?onboarding=1" : "/owner");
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
          <Avatar name={name} photo={avatar} />
          <div><strong>{name.trim() || "Your name"}</strong><p className="subtle">{profile.email}</p></div>
        </div>
        {profile.unavailable ? (
          <div className="empty" role="alert">Your profile couldn’t load. <a href="/profile">Try again</a></div>
        ) : (
          <form className="card form-card" onSubmit={save}>
            <div className="field">
              <label htmlFor="photo">Profile photo (optional)</label>
              <input id="photo" type="file" accept="image/jpeg,image/png,image/webp" disabled={!!busy}
                onChange={event => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file) void pickPhoto(file);
                }} />
              <p className="subtle" role="status">{busy === "photo" ? "Preparing photo…" : "Only your connections can see your photo. JPG, PNG or WebP, up to 8 MB."}</p>
              {avatar && <button className="back-button" type="button" disabled={!!busy}
                onClick={() => { setAvatar(null); setError(""); }}>Remove photo</button>}
            </div>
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
              <p className="subtle">Your accepted connections can see your name and area. Choose a neighbourhood from the suggestions for distance estimates, not a street address.</p>
            </div>
            <div className="field">
              <label className="dog-option">
                <input type="checkbox" checked={located && discoverable} disabled={!located}
                  onChange={event => setDiscoverable(event.target.checked)} />
                Show me to nearby neighbours
              </label>
              <p className="subtle">{located
                ? "Only your first name and a distance range appear within 15 km. No phone number, email or photo. Turning this off withdraws pending introductions."
                : "Choose an area from the suggestions to enable this. You can browse without being listed."}</p>
            </div>
            <button type="submit" className="primary" disabled={!!busy}>
              {busy === "save" ? "Saving…" : onboarding ? "Continue to your pets" : "Save changes"}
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
