import { appUrl, emailDate, emailTime, escapeHtml, notifyAfterSave } from "../../../lib/notifications";
import { requireUser } from "../../../lib/supabase-server";
import { createSupabaseAdminClient } from "../../../lib/supabase-admin";

type CreateRequestBody = {
  sitterId?: string;
  start?: string;
  end?: string;
  dogIds?: string[];
};

export async function POST(request: Request) {
  const { supabase, user } = await requireUser();
  if (!user) return Response.json({ error: "Sign in required." }, { status: 401 });
  let body: CreateRequestBody;
  try {
    body = await request.json() as CreateRequestBody;
  } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }

  if (!body.sitterId || !body.start || !body.end || !Array.isArray(body.dogIds) || body.dogIds.length === 0) {
    return Response.json({ error: "A sitter, dates, and at least one dog are required." }, { status: 400 });
  }

  const { dogIds } = body;
  const start = new Date(body.start);
  const end = new Date(body.end);
  if (Number.isNaN(start.valueOf()) || Number.isNaN(end.valueOf()) || end <= start) {
    return Response.json({ error: "End time must be after start time." }, { status: 400 });
  }

  const { data: requestRow, error: requestError } = await supabase
    .from("requests")
    .insert({ requester_id: user.id, sitter_id: body.sitterId, start: start.toISOString(), end: end.toISOString(), status: "pending" })
    .select("id")
    .single();
  if (requestError || !requestRow) return Response.json({ error: requestError?.message ?? "Could not create request." }, { status: 500 });

  const requestId = requestRow.id as string;
  const { error: dogsError } = await supabase.from("request_dogs").insert(
    dogIds.map((dogId) => ({ request_id: requestId, dog_id: dogId, requester_id: user.id })),
  );
  if (dogsError) {
    await supabase.from("request_dogs").delete().eq("request_id", requestId);
    await supabase.from("requests").delete().eq("id", requestId);
    return Response.json({ error: dogsError.message }, { status: 500 });
  }

  const notificationStatus = await notifyAfterSave(requestId, async () => {
    const admin = createSupabaseAdminClient();
    const [ownerResult, neighbourResult, dogsResult] = await Promise.all([
      admin.from("profiles").select("display_name").eq("id", user.id).single(),
      admin.from("profiles").select("display_name,email").eq("id", body.sitterId).single(),
      supabase.from("dogs").select("name").in("id", dogIds),
    ]);
    const ownerName = ownerResult.data?.display_name ?? "Your neighbour";
    const neighbour = neighbourResult.data;
    const dogNames = (dogsResult.data ?? []).map((dog) => dog.name);
    const dogCount = dogIds.length;
    const dateLabel = emailDate(start.toISOString()) + ", " + emailTime(start.toISOString()) + "–" + emailTime(end.toISOString());
    return {
      requestId,
      type: "request_created",
      recipient: neighbour?.email ?? null,
      subject: ownerName + " needs help on " + emailDate(start.toISOString()) + " · " + dogCount + " " + (dogCount === 1 ? "dog" : "dogs"),
      html: "<p><strong>" + escapeHtml(ownerName) + "</strong> asked you to care for " + dogCount + " " + (dogCount === 1 ? "dog" : "dogs") + ".</p><p>" + escapeHtml(dateLabel) + "</p><p>" + dogNames.map(escapeHtml).join(", ") + "</p><p><a href=\"" + appUrl("/neighbour") + "\">Open the neighbour view</a></p>",
    };
  });

  return Response.json({ requestId, notificationStatus }, { status: 201 });
}
