import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

// Magic link / Google OAuth буцаж ирэх цэг.
// 1) ?code=...            → PKCE (link-ийг ЯГ тэр browser дээр нээх ёстой)
// 2) ?token_hash=&type=   → email template-ээс шууд (аль ч browser дээр ажиллана)
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = (searchParams.get("type") ?? "email") as EmailOtpType;
  const supabase = await createClient();

  let errorMessage = searchParams.get("error_description");
  if (!errorMessage) {
    if (tokenHash) {
      const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
      errorMessage = error?.message ?? null;
    } else if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      errorMessage = error?.message ?? null;
    } else {
      errorMessage = "Link-д code/token_hash алга";
    }
  }

  if (errorMessage) {
    console.error("[auth/callback] нэвтрэлт амжилтгүй:", errorMessage);
    return NextResponse.redirect(`${origin}/login?error=${encodeURIComponent(errorMessage)}`);
  }
  const next = searchParams.get("next");
  const safe = next && next.startsWith("/") && !next.startsWith("//") ? next : "/projects";
  return NextResponse.redirect(`${origin}${safe}`);
}
