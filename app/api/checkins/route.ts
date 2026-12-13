import { supabaseServer } from "../../../lib/supabase-server";

type CheckinBody = { requestId?: string; neighbourId?: string; message?: string };

export async function POST(request: Request) {
  let body: CheckinBody;
  try {
    body = await request.json() as CheckinBody;
  } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }
  const message = body.message?.trim() ?? "";
  if (!body.requestId || !body.neighbourId || !message || message.length > 240) {
    return Response.json({ error: "A short check-in message is required." }, { status: 400 });
  }

  const { data: requestRow, error: requestError } = await supabaseServer
    .from("requests")
    .select("id")
    .eq("id", body.requestId)
    .eq("neighbour_id", body.neighbourId)
    .eq("status", "accepted")
    .maybeSingle();
  if (requestError) return Response.json({ error: requestError.message }, { status: 500 });
  if (!requestRow) return Response.json({ error: "Check-ins are available after accepting the request." }, { status: 409 });

  const { error } = await supabaseServer.from("checkins").insert({ request_id: body.requestId, message });
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ ok: true }, { status: 201 });
}
