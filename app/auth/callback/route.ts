import { NextResponse } from "next/server";
import { returnPath } from "../../../lib/auth-flow";
import { createServerSupabaseClient } from "../../../lib/supabase-server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = returnPath(url.searchParams.get("next"));
  const failure = new URL("/sign-in", url.origin);
  failure.searchParams.set("error", "callback");
  failure.searchParams.set("next", next);
  if (!code) return NextResponse.redirect(failure);

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.session) return NextResponse.redirect(failure);

  if (url.searchParams.get("recovery") === "1" || ("redirectType" in data && data.redirectType === "recovery")) {
    const reset = new URL("/reset-password", url.origin);
    reset.searchParams.set("next", next);
    return NextResponse.redirect(reset);
  }
  return NextResponse.redirect(new URL(next, url.origin));
}
