"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";

export type LocationSelection = {
  label: string;
  latitude: number;
  longitude: number;
  placeId: string;
};

type AutocompletePlace = {
  formatted_address?: string;
  name?: string;
  place_id?: string;
  geometry?: {
    location?: {
      lat(): number;
      lng(): number;
    };
  };
};

type AutocompleteInstance = {
  addListener(eventName: string, handler: () => void): { remove(): void };
  getPlace(): AutocompletePlace;
};

type GoogleMapsApi = {
  maps: {
    places: {
      Autocomplete: new (
        input: HTMLInputElement,
        options: {
          bounds: { north: number; south: number; east: number; west: number };
          componentRestrictions: { country: string };
          fields: string[];
          strictBounds: boolean;
          types: string[];
        },
      ) => AutocompleteInstance;
    };
  };
};

declare global {
  interface Window {
    google?: GoogleMapsApi;
  }
}

type Props = {
  value: string;
  onChange: (value: string) => void;
  onPlaceSelected: (selection: LocationSelection) => void;
};

const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

export default function LocationAutocomplete({ value, onChange, onPlaceSelected }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const selectionHandlerRef = useRef(onPlaceSelected);
  const [mapsReady, setMapsReady] = useState(false);
  const [mapsError, setMapsError] = useState("");

  useEffect(() => {
    selectionHandlerRef.current = onPlaceSelected;
  }, [onPlaceSelected]);

  useEffect(() => {
    if (!mapsReady || !inputRef.current || !window.google?.maps?.places) return;

    const autocomplete = new window.google.maps.places.Autocomplete(inputRef.current, {
      bounds: { north: 42.1, south: 40.3, east: 3.5, west: 0.8 },
      componentRestrictions: { country: "es" },
      fields: ["formatted_address", "geometry", "name", "place_id"],
      strictBounds: false,
      types: ["(regions)"],
    });
    const listener = autocomplete.addListener("place_changed", () => {
      const place = autocomplete.getPlace();
      const location = place.geometry?.location;
      if (!location) return;
      selectionHandlerRef.current({
        label: place.formatted_address ?? place.name ?? "",
        latitude: location.lat(),
        longitude: location.lng(),
        placeId: place.place_id ?? "",
      });
    });

    return () => listener.remove();
  }, [mapsReady]);

  return (
    <>
      <input
        ref={inputRef}
        id="village"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        maxLength={120}
        autoComplete="off"
        placeholder="Search a town or neighbourhood"
      />
      {apiKey ? (
        <>
          <Script
            id="google-maps-places"
            src={`https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&libraries=places&loading=async&language=ca&region=ES`}
            strategy="afterInteractive"
            onReady={() => setMapsReady(true)}
            onError={() => setMapsError("Location suggestions are unavailable; you can type the area manually.")}
          />
          {mapsError && <p className="subtle">{mapsError}</p>}
          {!mapsReady && !mapsError && <p className="subtle">Loading location suggestions…</p>}
        </>
      ) : (
        <p className="subtle">Add a Google Maps key to enable place suggestions.</p>
      )}
    </>
  );
}
