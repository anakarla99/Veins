import { supabaseServer } from "../../../../../lib/supabase-server";

type CareBody = { ownerId?: string; careDetails?: string };

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  let body: CareBody;
  try {
    body = await request.json() as CareBody;
  } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }
  const { id } = await params;
  const careDetails = body.careDetails?.trim() ?? "";
  if (!id || !body.ownerId || !careDetails) {
    return Response.json({ error: "Care details are required for the selected dog." }, { status: 400 });
  }
  if (careDetails.length > 1000) {
    return Response.json({ error: "Keep care details under 1,000 characters." }, { status: 400 });
  }

  const { data, error } = await supabaseServer
    .from("dogs")
    .update({ care_details: careDetails })
    .eq("id", id)
    .eq("owner_id", body.ownerId)
    .select("id,care_details")
    .maybeSingle();
  if (error) return Response.json({ error: error.message }, { status: 500 });
  if (!data) return Response.json({ error: "Dog not found for this owner." }, { status: 404 });
  return Response.json({ id: data.id, careDetails: data.care_details });
}
