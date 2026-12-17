import "server-only";

import { Resend } from "resend";
import { createSupabaseAdminClient } from "./supabase-admin";

export type NotificationType = "request_created" | "request_accepted" | "request_declined";

type NotificationInput = {
  requestId: string;
  type: NotificationType;
  recipient: string | null;
  subject: string;
  html: string;
};

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;
const from = process.env.RESEND_FROM_EMAIL ?? "onboarding@resend.dev";

// The request is already committed. A contact lookup or log failure must
// never turn that success into an HTTP 500 and prompt a duplicate request.
export async function notifyAfterSave(requestId: string, prepare: () => Promise<NotificationInput>) {
  try {
    return await sendNotification(await prepare());
  } catch (error) {
    console.error("[notifications] could not finish notification for", requestId, error);
    return "failed";
  }
}

async function sendNotification(input: NotificationInput): Promise<"sent" | "failed" | "skipped"> {
  let status: "sent" | "failed" = "failed";

  // Demo profiles have no inbox. Do not send or log a simulated delivery.
  if (input.recipient?.endsWith("@veins.example.invalid")) return "skipped";
  try {
    if (!input.recipient) throw new Error("The recipient has no email address.");
    if (!resend) throw new Error("RESEND_API_KEY is missing.");

    const result = await resend.emails.send({
      from,
      to: input.recipient,
      subject: input.subject,
      html: input.html,
    });
    if (result.error) throw new Error(result.error.message);
    status = "sent";
  } catch (error) {
    console.error("[notifications] " + input.type + " email failed", error);
  }

  const { error: recordError } = await createSupabaseAdminClient().from("notifications").insert({
    request_id: input.requestId,
    type: input.type,
    recipient: input.recipient ?? "missing-recipient",
    status,
  });
  if (recordError) console.error("[notifications] could not record notification", recordError);

  return status;
}

export function appUrl(path: string) {
  return new URL(path, process.env.APP_URL ?? "http://localhost:3000").toString();
}

export function emailDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" }).format(new Date(value));
}

export function emailTime(value: string) {
  return new Intl.DateTimeFormat("en-GB", { timeStyle: "short" }).format(new Date(value));
}

export function escapeHtml(value: string) {
  return value.replace(/[&<>'"]/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "'": "&#39;",
    '"': "&quot;",
  })[character] ?? character);
}
