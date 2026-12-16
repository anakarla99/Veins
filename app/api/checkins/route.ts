import { requireUser } from "../../../lib/supabase-server";

type CheckinBody = { requestId?: string; message?: string };

export async function POST(request: Request) {
  const { supabase, user } = await requireUser();
  if (!user) return Response.json({ error: "Sign in required." }, { status: 401 });
  let body: CheckinBody;
  try {
    body = await request.json() as CheckinBody;
  } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }
  const message = body.message?.trim() ?? "";
  if (!body.requestId || !message || message.length > 240) {
    return Response.json({ error: "A short check-in message is required." }, { status: 400 });
  }

  const { data: requestRow, error: requestError } = await supabase
    .from("requests")
    .select("id")
    .eq("id", body.requestId)
    .eq("sitter_id", user.id)
    .eq("status", "accepted")
    .maybeSingle();
  if (requestError) return Response.json({ error: requestError.message }, { status: 500 });
  if (!requestRow) return Response.json({ error: "Check-ins are available after accepting the request." }, { status: 409 });

  const { error } = await supabase.from("checkins").insert({ request_id: body.requestId, message });
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ ok: true }, { status: 201 });
}
