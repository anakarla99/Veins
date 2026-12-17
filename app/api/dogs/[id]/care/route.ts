import { requireUser } from "../../../../../lib/supabase-server";

type CareBody = { careDetails?: string };

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { supabase, user } = await requireUser();
  if (!user) return Response.json({ error: "Sign in required." }, { status: 401 });
  let body: CareBody;
  try {
    body = await request.json() as CareBody;
  } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }
  const { id } = await params;
  const careDetails = body.careDetails?.trim() ?? "";
  if (!id || !careDetails) {
    return Response.json({ error: "Care details are required for the selected pet." }, { status: 400 });
  }
  if (careDetails.length > 1000) {
    return Response.json({ error: "Keep care details under 1,000 characters." }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("dogs")
    .update({ care_details: careDetails })
    .eq("id", id)
    .eq("owner_id", user.id)
    .select("id,care_details")
    .maybeSingle();
  if (error) return Response.json({ error: error.message }, { status: 500 });
  if (!data) return Response.json({ error: "Pet not found for this owner." }, { status: 404 });
  return Response.json({ id: data.id, careDetails: data.care_details });
}
