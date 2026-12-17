import test from "node:test";
import assert from "node:assert/strict";
import { displayStatus, whatsappInvite } from "../lib/guest.ts";

test("the private link survives WhatsApp draft encoding", () => {
  const invite = whatsappInvite("https://example.test", "abc", "Coco & Pip", "Fri 9–12", "12025550146");
  const url = new URL(invite.href);
  assert.equal(url.origin + url.pathname, "https://wa.me/12025550146");
  assert.equal(url.hash, "");
  const draft = url.searchParams.get("text");
  assert.ok(draft.includes("Coco & Pip"));
  assert.ok(draft.endsWith("https://example.test/guest#abc"));
  for (const number of [undefined, "", "123", "1234567?text=other"]) {
    assert.throws(() => whatsappInvite("https://example.test", "abc", "Pip", "Fri", number));
  }
});

test("expiry only changes open guest sit labels", () => {
  const past = { guest_name: "Sam", end: "2000-01-01T10:00:00Z" };
  assert.equal(displayStatus({ ...past, status: "accepted" }), "ended");
  assert.equal(displayStatus({ ...past, status: "pending" }), "expired");
  assert.equal(displayStatus({ ...past, status: "declined" }), "declined");
  assert.equal(displayStatus({ ...past, status: "accepted", guest_name: null }), "accepted");
});
