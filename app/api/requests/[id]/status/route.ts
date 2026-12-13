import { appUrl, emailDate, emailTime, escapeHtml, sendNotification } from "../../../../../lib/notifications";
import { supabaseServer } from "../../../../../lib/supabase-server";

type StatusBody = { status?: "accepted" | "declined"; neighbourId?: string };

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  let body: StatusBody;
  try {
    body = await request.json() as StatusBody;
  } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }
  const { id } = await params;
  if (!id || !body.neighbourId || (body.status !== "accepted" && body.status !== "declined")) {
    return Response.json({ error: "A neighbour and a valid status are required." }, { status: 400 });
  }

  const { data: updatedRequest, error: updateError } = await supabaseServer
    .from("requests")
    .update({ status: body.status })
    .eq("id", id)
    .eq("neighbour_id", body.neighbourId)
    .eq("status", "pending")
    .select("id,owner_id,neighbour_id,start,end,status")
    .maybeSingle();
  if (updateError) return Response.json({ error: updateError.message }, { status: 500 });
  if (!updatedRequest) return Response.json({ error: "This request is no longer waiting for a reply." }, { status: 409 });

  const [ownerResult, neighbourResult, requestDogsResult] = await Promise.all([
    supabaseServer.from("owners").select("name,email").eq("id", updatedRequest.owner_id).single(),
    supabaseServer.from("neighbours").select("name").eq("id", updatedRequest.neighbour_id).single(),
    supabaseServer.from("request_dogs").select("dog_id").eq("request_id", id),
  ]);
  const dogIds = (requestDogsResult.data ?? []).map((row) => row.dog_id);
  const dogsResult = dogIds.length ? await supabaseServer.from("dogs").select("name").in("id", dogIds) : { data: [] as Array<{ name: string }> };
  const owner = ownerResult.data;
  const neighbourName = neighbourResult.data?.name ?? "Your neighbour";
  const dogNames = (dogsResult.data ?? []).map((dog) => dog.name);
  const dateLabel = emailDate(updatedRequest.start) + ", " + emailTime(updatedRequest.start) + "–" + emailTime(updatedRequest.end);
  const accepted = body.status === "accepted";
  const notificationStatus = await sendNotification({
    requestId: id,
    type: accepted ? "request_accepted" : "request_declined",
    recipient: owner?.email ?? null,
    subject: accepted
      ? neighbourName + " accepted " + (owner?.name ?? "your") + " dog-care request"
      : neighbourName + " can't help with " + (owner?.name ?? "your") + " dog-care request",
    html: accepted
      ? "<p><strong>" + escapeHtml(neighbourName) + "</strong> accepted your request.</p><p>" + escapeHtml(dateLabel) + "</p><p>Dogs: " + dogNames.map(escapeHtml).join(", ") + "</p><p><a href=\"" + appUrl("/owner") + "\">Open the owner view</a></p>"
      : "<p><strong>" + escapeHtml(neighbourName) + "</strong> can't help this time.</p><p>" + escapeHtml(dateLabel) + "</p><p><a href=\"" + appUrl("/owner?screen=neighbours") + "\">Choose another neighbour</a></p>",
  });

  return Response.json({ status: body.status, notificationStatus });
}
