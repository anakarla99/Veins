import test from "node:test";
import assert from "node:assert/strict";
import { normalizeHandle, messageLink } from "../lib/contacts.ts";

test("international numbers are stored as digits and usernames without @", () => {
  assert.equal(normalizeHandle("WhatsApp", "+34 (600) 123-456"), "34600123456");
  assert.equal(normalizeHandle("WhatsApp", "0034 600 123 456"), "34600123456");
  assert.equal(normalizeHandle("Telegram", "@Test_One"), "test_one");
  assert.equal(normalizeHandle("Telegram", "https://example.test"), null);
  assert.equal(normalizeHandle("WhatsApp", "+123?text=x"), null);
});

test("chat drafts keep punctuation and unicode inside one text parameter", () => {
  const draft = "Luna & Coco? 🐾 4–5 #1";
  for (const [channel, handle, base] of [
    ["WhatsApp", "34600123456", "https://wa.me/"],
    ["Telegram", "test_one", "https://t.me/"],
  ]) {
    const url = new URL(messageLink({ channel, handle }, draft));
    assert.equal(url.origin + url.pathname, base + handle);
    assert.deepEqual([...url.searchParams], [["text", draft]]);
  }
});

test("a missing or invalid number never opens a general WhatsApp picker", () => {
  for (const handle of ["", undefined, "?", "123456789?text=other"]) {
    assert.throws(() => messageLink({ channel: "WhatsApp", handle }, "Hi"));
  }
});
