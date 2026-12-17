import "server-only";
import { redirect } from "next/navigation";
import { requireUser } from "./supabase-server";

export async function currentProfile() {
  const { supabase, user } = await requireUser();
  if (!user) redirect("/sign-in");

  const { data, error } = await supabase.from("profiles")
    .select("display_name,village_or_area,avatar,discoverable,latitude,longitude")
    .eq("id", user.id)
    .single();

  return {
    id: user.id,
    name: data?.display_name?.trim() || user.user_metadata?.full_name || "",
    email: user.email ?? "",
    avatar: data?.avatar ?? null,
    discoverable: data?.discoverable === true,
    located: data?.latitude != null && data?.longitude != null,
    area: data?.village_or_area ?? "",
    unavailable: Boolean(error),
  };
}
