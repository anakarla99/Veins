import test from "node:test";
import assert from "node:assert/strict";
import { returnPath, callbackUrl, authMessage } from "../lib/auth-flow.ts";

test("Google, signup and recovery preserve local invitations", () => {
  const invite = "/invite/abff8710-733b-439a-96d2-385479076553";
  const origin = "https://veins-orpin.vercel.app";
  assert.equal(returnPath(invite), invite);
  for (const recovery of [false, true]) {
    const target = new URL(callbackUrl(origin, invite, recovery));
    assert.equal(target.origin, origin);
    assert.equal(target.pathname, "/auth/callback");
    assert.equal(target.searchParams.get("next"), invite);
    assert.equal(target.searchParams.has("recovery"), recovery);
  }
});

test("reject non-app destinations and keep known routes", () => {
  for (const next of [null, "//elsewhere.test", "/\\elsewhere.test", "https://elsewhere.test", "/auth/callback", "/invite/not-a-token", "/sign-in"]) {
    assert.equal(returnPath(next), "/owner");
  }
  for (const next of ["/neighbour", "/profile", "/connections", "/owner?screen=neighbours"]) {
    assert.equal(returnPath(next), next);
  }
});

test("auth failures get safe, actionable messages", () => {
  assert.match(authMessage({ code: "invalid_credentials" }), /Email or password/);
  assert.match(authMessage({ code: "email_not_confirmed" }), /Confirm your email/);
  assert.match(authMessage({ status: 429 }), /wait/);
  assert.match(authMessage({ code: "email_address_not_authorized" }), /Google/);
  assert.doesNotMatch(authMessage({ code: "internal_details" }), /internal_details/);
});
