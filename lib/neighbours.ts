import { supabase } from "./supabase";
import { distanceKm } from "./distance";

export type Neighbour = {
  id: string;
  name: string;
  avatar: string | null;
  area: string | null;
  km: number | null;
};

export async function neighboursByDistance(userId: string, ids: string[]): Promise<Neighbour[]> {
  if (!ids.length) return [];
  const [me, others] = await Promise.all([
    supabase.from("profiles").select("latitude,longitude").eq("id", userId).single(),
    supabase.from("visible_profiles").select("id,display_name,village_or_area,latitude,longitude,avatar").in("id", ids),
  ]);
  if (me.error) throw me.error;
  if (others.error) throw others.error;
  return others.data.map(row => ({
    id: row.id, name: row.display_name?.trim() || "Neighbour",
    area: row.village_or_area, avatar: row.avatar, km: distanceKm(me.data, row),
  })).sort((a, b) => (a.km ?? Infinity) - (b.km ?? Infinity) || a.name.localeCompare(b.name));
}
