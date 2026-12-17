type Point = { latitude: number | null; longitude: number | null };

function valid(point: Point | null): point is { latitude: number; longitude: number } {
  return !!point && typeof point.latitude === "number" && Math.abs(point.latitude) <= 90
    && typeof point.longitude === "number" && Math.abs(point.longitude) <= 180;
}

// Great-circle distance between the centres of two selected areas, not a route.
export function distanceKm(a: Point | null, b: Point | null) {
  if (!valid(a) || !valid(b)) return null;
  const rad = Math.PI / 180;
  const h = Math.sin((b.latitude - a.latitude) * rad / 2) ** 2
    + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad)
    * Math.sin((b.longitude - a.longitude) * rad / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, h)));
}

export function distanceLabel(km: number | null) {
  if (km === null) return "Distance unavailable";
  if (km < 0.1) return "Under 100 m";
  return km < 0.95 ? "≈ " + Math.round(km * 10) * 100 + " m" : "≈ " + km.toFixed(1) + " km";
}
