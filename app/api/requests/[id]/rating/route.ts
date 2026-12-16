import { requireUser } from "../../../../../lib/supabase-server";

type RatingBody = { stars?: number; thanks?: string };

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { supabase, user } = await requireUser();
  if (!user) return Response.json({ error: "Sign in required." }, { status: 401 });
  const body = await request.json().catch(() => null) as RatingBody | null;
  const { id } = await params;
  const stars = body?.stars;
  const thanks = body?.thanks?.trim() || null;
  if (!id || !Number.isInteger(stars) || !stars || stars < 1 || stars > 5 || (thanks?.length ?? 0) > 500) {
    return Response.json({ error: "Choose 1–5 stars and keep the note under 500 characters." }, { status: 400 });
  }
  const { data: sit, error: sitError } = await supabase.from("requests").select("id").eq("id", id).eq("requester_id", user.id).eq("status", "done").maybeSingle();
  if (sitError) return Response.json({ error: sitError.message }, { status: 500 });
  if (!sit) return Response.json({ error: "Only the owner can rate a completed sit." }, { status: 409 });
  const { error } = await supabase.from("ratings").insert({ request_id: id, stars, thanks });
  if (error) return Response.json({ error: error.code === "23505" ? "This sit has already been rated." : error.message }, { status: 409 });
  return Response.json({ ok: true }, { status: 201 });
}
