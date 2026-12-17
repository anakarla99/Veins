"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";

export type LocationSelection = {
  label: string;
  latitude: number;
  longitude: number;
  placeId: string;
};

type AreaWidget = HTMLElement & { value: string };
type SelectionEvent = Event & {
  placePrediction: {
    text: { toString(): string };
    toPlace(): {
      id: string;
      location?: { lat(): number; lng(): number };
      fetchFields(options: { fields: string[] }): Promise<unknown>;
    };
  };
};

declare global {
  interface Window {
    google?: { maps: {
      importLibrary(name: "places"): Promise<{
        PlaceAutocompleteElement: new (options: {
          includedRegionCodes: string[];
          includedPrimaryTypes: string[];
          locationBias: { center: { lat: number; lng: number }; radius: number };
          placeholder: string;
        }) => AreaWidget;
      }>;
    } };
  }
}

type Props = {
  value: string;
  onChange: (value: string) => void;
  onPlaceSelected: (selection: LocationSelection) => void;
};

const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
const placeholder = "Search a town or neighbourhood";

export default function LocationAutocomplete(props: Props) {
  const host = useRef<HTMLDivElement>(null);
  const latest = useRef(props);
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<"loading" | "search" | "manual" | "error">(apiKey ? "loading" : "manual");

  useEffect(() => { latest.current = props; }, [props]);

  const manual = mode === "manual" || mode === "error";
  useEffect(() => {
    if (!ready || manual) return;
    let active = true;
    let revision = 0;
    let widget: AreaWidget | undefined;
    const fallback = () => { if (active) setMode("error"); };

    async function init() {
      if (!window.google?.maps) return fallback();
      const { PlaceAutocompleteElement } = await window.google.maps.importLibrary("places");
      if (!active || !host.current) return;
      const input = new PlaceAutocompleteElement({
        includedRegionCodes: ["es"],
        includedPrimaryTypes: ["(regions)"],
        locationBias: { center: { lat: 41.3874, lng: 2.1686 }, radius: 40000 },
        placeholder,
      });
      widget = input;
      input.id = "village";
      input.setAttribute("aria-label", "Village or area");
      input.setAttribute("maxlength", "120");
      input.addEventListener("gmp-error", fallback);
      input.addEventListener("input", () => {
        revision++;
        latest.current.onChange(input.value);
      });
      input.addEventListener("gmp-select", async (event) => {
        const selection = ++revision;
        const { placePrediction } = event as SelectionEvent;
        const label = placePrediction.text.toString();
        latest.current.onChange(label);
        try {
          const place = placePrediction.toPlace();
          await place.fetchFields({ fields: ["location"] });
          if (!active || selection !== revision || !place.location) return;
          latest.current.onPlaceSelected({
            label, placeId: place.id,
            latitude: place.location.lat(), longitude: place.location.lng(),
          });
        } catch {
          if (selection === revision) fallback();
        }
      });
      host.current.append(input);
      setMode("search");
    }

    void init().catch(fallback);
    return () => { active = false; widget?.remove(); };
  }, [ready, manual]);

  return (
    <>
      {!manual && (
        <Script
          id="google-maps-places"
          src={`https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey!)}&libraries=places&language=ca&region=ES`}
          strategy="afterInteractive"
          onReady={() => setReady(true)}
          onError={() => setMode("error")}
        />
      )}
      <div ref={host} />
      {mode === "search" ? (
        <button type="button" className="back-button" onClick={() => setMode("manual")}>
          Type area manually
        </button>
      ) : (
        <input id="village" value={props.value} maxLength={120} autoComplete="off"
          placeholder={placeholder}
          onChange={(event) => { setMode("manual"); props.onChange(event.target.value); }}
        />
      )}
      {mode === "error" && <p className="subtle" role="status">Suggestions are unavailable. Type your area to continue.</p>}
    </>
  );
}
