import { appUrl, emailDate, emailTime, escapeHtml, sendNotification } from "../../../lib/notifications";
import { supabaseServer } from "../../../lib/supabase-server";

type CreateRequestBody = {
  ownerId?: string;
  neighbourId?: string;
  start?: string;
  end?: string;
  dogIds?: string[];
};

export async function POST(request: Request) {
  let body: CreateRequestBody;
  try {
    body = await request.json() as CreateRequestBody;
  } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }

  if (!body.ownerId || !body.neighbourId || !body.start || !body.end || !Array.isArray(body.dogIds) || body.dogIds.length === 0) {
    return Response.json({ error: "Owner, neighbour, dates, and at least one dog are required." }, { status: 400 });
  }

  const start = new Date(body.start);
  const end = new Date(body.end);
  if (Number.isNaN(start.valueOf()) || Number.isNaN(end.valueOf()) || end <= start) {
    return Response.json({ error: "End time must be after start time." }, { status: 400 });
  }

  const { data: requestRow, error: requestError } = await supabaseServer
    .from("requests")
    .insert({ owner_id: body.ownerId, neighbour_id: body.neighbourId, start: start.toISOString(), end: end.toISOString(), status: "pending" })
    .select("id")
    .single();
  if (requestError || !requestRow) return Response.json({ error: requestError?.message ?? "Could not create request." }, { status: 500 });

  const requestId = requestRow.id as string;
  const { error: dogsError } = await supabaseServer.from("request_dogs").insert(
    body.dogIds.map((dogId) => ({ request_id: requestId, dog_id: dogId, owner_id: body.ownerId })),
  );
  if (dogsError) {
    await supabaseServer.from("request_dogs").delete().eq("request_id", requestId);
    await supabaseServer.from("requests").delete().eq("id", requestId);
    return Response.json({ error: dogsError.message }, { status: 500 });
  }

  const [ownerResult, neighbourResult, dogsResult] = await Promise.all([
    supabaseServer.from("owners").select("name").eq("id", body.ownerId).single(),
    supabaseServer.from("neighbours").select("name,email").eq("id", body.neighbourId).single(),
    supabaseServer.from("dogs").select("name").in("id", body.dogIds),
  ]);
  const ownerName = ownerResult.data?.name ?? "Your neighbour";
  const neighbour = neighbourResult.data;
  const dogNames = (dogsResult.data ?? []).map((dog) => dog.name);
  const dogCount = body.dogIds.length;
  const dateLabel = emailDate(start.toISOString()) + ", " + emailTime(start.toISOString()) + "–" + emailTime(end.toISOString());
  const notificationStatus = await sendNotification({
    requestId,
    type: "request_created",
    recipient: neighbour?.email ?? null,
    subject: ownerName + " needs help on " + emailDate(start.toISOString()) + " · " + dogCount + " " + (dogCount === 1 ? "dog" : "dogs"),
    html: "<p><strong>" + escapeHtml(ownerName) + "</strong> asked you to care for " + dogCount + " " + (dogCount === 1 ? "dog" : "dogs") + ".</p><p>" + escapeHtml(dateLabel) + "</p><p>" + dogNames.map(escapeHtml).join(", ") + "</p><p><a href=\"" + appUrl("/neighbour") + "\">Open the neighbour view</a></p>",
  });

  return Response.json({ requestId, notificationStatus }, { status: 201 });
}
