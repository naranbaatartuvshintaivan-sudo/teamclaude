import "server-only";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import type { Profile } from "./types";

/**
 * Профайл байхгүй бол Google/email мэдээллээс автоматаар үүсгэнэ → onboarding form бөглөх шаардлагагүй.
 * Nickname: нэр эсвэл email-ийн @-ийн өмнөх хэсэг → a-z0-9_ ; давхцвал ард нь тоо залгана.
 */
export async function ensureProfile(supabase: SupabaseClient, user: User): Promise<Profile | null> {
  const { data: existing } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle<Profile>();
  if (existing) return existing;

  const meta = user.user_metadata ?? {};
  const fullName = (meta.full_name ?? meta.name ?? "") as string;
  const base =
    (user.email?.split("@")[0] ?? fullName)
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, "")
      .slice(0, 18) || "user";
  const nick0 = base.length >= 2 ? base : `${base}_1`;

  for (let i = 0; i < 6; i++) {
    const nickname = i === 0 ? nick0 : `${nick0.slice(0, 18)}${Math.floor(100 + Math.random() * 900)}`;
    const { data, error } = await supabase
      .from("profiles")
      .insert({
        id: user.id,
        nickname,
        display_name: fullName || null,
        avatar_url: (meta.avatar_url ?? meta.picture ?? null) as string | null,
        ai_tools: [],
        can_run_claude_code: false,
      })
      .select("*")
      .single<Profile>();
    if (!error) return data;
    if (error.code !== "23505") {
      console.error("[ensureProfile] алдаа:", error);
      return null;
    }
  }
  return null;
}
