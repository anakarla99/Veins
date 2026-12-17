import { appUrl, emailDate, emailTime, escapeHtml, notifyAfterSave } from "../../../../../lib/notifications";
import { requireUser } from "../../../../../lib/supabase-server";
import { createSupabaseAdminClient } from "../../../../../lib/supabase-admin";

type StatusBody = { status?: "accepted" | "declined" };

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { supabase, user } = await requireUser();
  if (!user) return Response.json({ error: "Sign in required." }, { status: 401 });
  const body = await request.json().catch(() => null) as StatusBody | null;
  const { id } = await params;
  if (!id || !body || (body.status !== "accepted" && body.status !== "declined")) return Response.json({ error: "A valid status is required." }, { status: 400 });
  const { data: updated, error } = await supabase.from("requests").update({ status: body.status }).eq("id", id).eq("sitter_id", user.id).eq("status", "pending").select("id,requester_id,sitter_id,start,end").maybeSingle();
  if (error) return Response.json({ error: error.message }, { status: 500 });
  if (!updated) return Response.json({ error: "This request is no longer waiting for your reply." }, { status: 409 });
  const notificationStatus = await notifyAfterSave(id, async () => {
    const admin = createSupabaseAdminClient();
    const [requester, sitter, dogLinks] = await Promise.all([
      admin.from("profiles").select("display_name,email").eq("id", updated.requester_id).single(),
      admin.from("profiles").select("display_name").eq("id", updated.sitter_id).single(),
      supabase.from("request_dogs").select("dog_id").eq("request_id", id),
    ]);
    const dogIds = (dogLinks.data ?? []).map((row) => row.dog_id);
    const dogs = dogIds.length ? await supabase.from("dogs").select("name").in("id", dogIds) : { data: [] as Array<{ name: string }> };
    const sitterName = sitter.data?.display_name ?? "Your neighbour";
    const accepted = body.status === "accepted";
    const date = emailDate(updated.start) + ", " + emailTime(updated.start) + "–" + emailTime(updated.end);
    return {
      requestId: id, type: accepted ? "request_accepted" : "request_declined", recipient: requester.data?.email ?? null,
      subject: accepted ? `${sitterName} accepted your pet-care request` : `${sitterName} can't help with your pet-care request`,
      html: accepted ? `<p><strong>${escapeHtml(sitterName)}</strong> accepted your request.</p><p>${escapeHtml(date)}</p><p>Pets: ${(dogs.data ?? []).map((dog) => escapeHtml(dog.name)).join(", ")}</p><p><a href="${appUrl("/owner")}">Open your pets</a></p>` : `<p><strong>${escapeHtml(sitterName)}</strong> can't help this time.</p><p>${escapeHtml(date)}</p><p><a href="${appUrl("/owner?screen=neighbours")}">Choose another neighbour</a></p>`,
    };
  });
  return Response.json({ status: body.status, notificationStatus });
}
