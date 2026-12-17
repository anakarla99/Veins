export type Channel = "WhatsApp" | "Telegram";
export type Contact = { id: string; name: string; channel: Channel; handle: string };

export function normalizeHandle(channel: Channel, value: string) {
  if (channel === "WhatsApp") {
    const number = value.replace(/[\s()-]/g, "").replace(/^(\+|00)/, "");
    return /^[1-9][0-9]{6,14}$/.test(number) ? number : null;
  }
  const username = value.trim().replace(/^@/, "").toLowerCase();
  return /^[a-z][a-z0-9_]{4,31}$/.test(username) ? username : null;
}

export function messageLink(person: Contact, text: string) {
  if (!person.handle || normalizeHandle(person.channel, person.handle) !== person.handle) {
    throw new Error("Select a valid private contact");
  }
  const base = person.channel === "WhatsApp" ? "https://wa.me/" : "https://t.me/";
  return base + encodeURIComponent(person.handle) + "?text=" + encodeURIComponent(text);
}
