export type GuestLink = { token: string; contact_id: string | null };

export function displayStatus(row: { guest_name: string | null; status: string; end: string }) {
  if (row.guest_name && Date.parse(row.end) <= Date.now()) {
    if (row.status === "pending") return "expired";
    if (row.status === "accepted") return "ended";
  }
  return row.status;
}

export function whatsappInvite(origin: string, token: string, pets: string, when: string, phone: string) {
  if (!/^[1-9][0-9]{6,14}$/.test(phone)) throw new Error("A saved WhatsApp number is required");
  const link = origin + "/guest#" + token;
  const message = "Could you look after " + pets + " on " + when + "? " +
    "Tap this private link to reply and send updates during the sit. No account needed. Please don’t forward it:\n" + link;
  return { link, href: "https://wa.me/" + phone + "?text=" + encodeURIComponent(message) };
}
