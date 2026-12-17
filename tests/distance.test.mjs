// Run with node --experimental-strip-types --test tests/distance.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { distanceKm, distanceLabel } from "../lib/distance.ts";

const origin = { latitude: 0, longitude: 0 };
test("zero coordinates are valid and distances are symmetric", () => {
  const east = { latitude: 0, longitude: 1 };
  assert.equal(distanceKm(origin, origin), 0);
  assert.equal(distanceLabel(0), "Under 100 m");
  assert.ok(Math.abs(distanceKm(origin, east) - 111.195) < 0.001);
  assert.equal(distanceKm(origin, east), distanceKm(east, origin));
});

test("missing and invalid locations don't become zero-distance matches", () => {
  for (const invalid of [null, {}, { latitude: null, longitude: 0 }, { latitude: 91, longitude: 0 },
    { latitude: 1, longitude: NaN }, { latitude: 0, longitude: 181 }]) {
    assert.equal(distanceKm(origin, invalid), null);
    assert.equal(distanceKm(invalid, origin), null);
  }
  assert.equal(distanceLabel(null), "Distance unavailable");
});

test("neighbourhood distances use rounded metric units", () => {
  assert.equal(distanceLabel(0.42), "≈ 400 m");
  assert.equal(distanceLabel(1.67), "≈ 1.7 km");
  const barcelona = { latitude: 41.38, longitude: 2.17 };
  const badalona = { latitude: 41.45, longitude: 2.24 };
  const km = distanceKm(barcelona, badalona);
  assert.ok(km > 9.6 && km < 9.9);
});
