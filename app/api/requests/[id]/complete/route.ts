import { requireUser } from "../../../../../lib/supabase-server";

export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { supabase, user } = await requireUser();
  if (!user) return Response.json({ error: "Sign in required." }, { status: 401 });
  const { id } = await params;
  const { data, error } = await supabase
    .from("requests")
    .update({ status: "done", completed_at: new Date().toISOString() })
    .eq("id", id)
    .eq("sitter_id", user.id)
    .eq("status", "accepted")
    .select("id,completed_at")
    .maybeSingle();
  if (error) return Response.json({ error: error.message }, { status: 500 });
  if (!data) return Response.json({ error: "Only the accepted sitter can complete this sit." }, { status: 409 });
  return Response.json(data);
}
