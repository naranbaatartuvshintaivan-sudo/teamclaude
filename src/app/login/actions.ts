"use server";

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { toNickname } from "@/lib/nickname";

/**
 * Зөвхөн нэрээр нэвтрэх (нууц үг, email, Google хэрэггүй).
 *  - Шинэ нэр → account + профайл автоматаар үүснэ.
 *  - Бүртгэлтэй нэр → энэ browser өмнө нь тэр нэрээр орж байсан бол шууд орно.
 *    Шинэ төхөөрөмжөөс бол өөрийн project-ийн invite code шаардана (танихгүй хүн бусдын нэрээр орохоос сэргийлнэ).
 * Session-ыг admin magic link token → verifyOtp-оор server дээр үүсгэнэ (мэйл илгээхгүй).
 */
const KNOWN_COOKIE = "tc_known";
const sign = (nick: string) => createHmac("sha256", process.env.SUPABASE_SERVICE_ROLE_KEY!).update(`known:${nick}`).digest("hex").slice(0, 32);

function knowsDevice(raw: string | undefined, nick: string) {
  if (!raw) return false;
  return raw.split(",").some((entry) => {
    const [n, sig] = entry.split(".");
    if (n !== nick || !sig) return false;
    const a = Buffer.from(sig);
    const b = Buffer.from(sign(nick));
    return a.length === b.length && timingSafeEqual(a, b);
  });
}

type State = { error?: string; needCode?: boolean } | null;

export async function nameLogin(_prev: State, form: FormData): Promise<State> {
  const name = String(form.get("name") ?? "").trim().slice(0, 40);
  const code = String(form.get("code") ?? "").trim();
  const nextRaw = String(form.get("next") ?? "");
  const next = nextRaw.startsWith("/") && !nextRaw.startsWith("//") ? nextRaw : "/projects";
  const nickname = toNickname(name);
  if (nickname.length < 2) return { error: "Нэр дор хаяж 2 үсэгтэй байх ёстой" };

  const admin = createAdminClient();
  const jar = await cookies();
  const { data: existing } = await admin.from("profiles").select("id, nickname").eq("nickname", nickname).maybeSingle();

  let userId: string;
  let email: string;
  if (existing) {
    let allowed = knowsDevice(jar.get(KNOWN_COOKIE)?.value, nickname);
    if (!allowed && code) {
      // Invite code нь энэ хүний гишүүн болсон project-ийнх бол зөвшөөрнө
      const { data: proj } = await admin.from("projects").select("id").eq("invite_code", code).maybeSingle();
      if (proj) {
        const { data: m } = await admin.from("project_members").select("user_id").eq("project_id", proj.id).eq("user_id", existing.id).maybeSingle();
        allowed = !!m;
      }
    }
    if (!allowed) {
      return {
        needCode: true,
        error: code
          ? `@${nickname} нэр өөр хүнд бүртгэлтэй (эсвэл чи энэ project-д хараахан ороогүй). Өөр нэр сонго, эсвэл өмнө орж байсан browser-оосоо нээ.`
          : `@${nickname} нэр бүртгэлтэй байна. Шинэ төхөөрөмжөөс орж байгаа бол өөрийн project-ийн invite code-оо оруул (эсвэл өөр нэр сонго).`,
      };
    }
    const { data: u, error } = await admin.auth.admin.getUserById(existing.id);
    if (error || !u.user?.email) return { error: "Account олдсонгүй" };
    userId = existing.id;
    email = u.user.email;
  } else {
    // Шинэ хэрэглэгч: дотоод email (хэзээ ч мэйл явахгүй) + баталгаажсан
    email = `${nickname}.${randomBytes(3).toString("hex")}@users.teamclaude.app`;
    const { data: created, error } = await admin.auth.admin.createUser({
      email,
      email_confirm: true,
      user_metadata: { full_name: name },
    });
    if (error || !created.user) return { error: `Бүртгэл үүссэнгүй: ${error?.message}` };
    userId = created.user.id;
    const { error: pErr } = await admin.from("profiles").insert({ id: userId, nickname, display_name: name, ai_tools: [] });
    if (pErr) {
      await admin.auth.admin.deleteUser(userId); // хагас үүссэн account үлдээхгүй
      return { error: pErr.code === "23505" ? "Энэ нэрийг яг одоо өөр хүн авлаа, дахин оролд" : pErr.message };
    }
  }

  // Мэйл илгээлгүйгээр magic link token үүсгээд энд шууд session болгоно
  const { data: link, error: lErr } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (lErr || !link.properties?.hashed_token) return { error: `Нэвтрэлт амжилтгүй: ${lErr?.message}` };
  const supabase = await createClient();
  const { error: vErr } = await supabase.auth.verifyOtp({ type: "magiclink", token_hash: link.properties.hashed_token });
  if (vErr) return { error: `Нэвтрэлт амжилтгүй: ${vErr.message}` };

  // Энэ browser-ыг "танил" болгоно → дараа нь нэрээрээ шууд орно
  const prev = (jar.get(KNOWN_COOKIE)?.value ?? "").split(",").filter((e) => e && !e.startsWith(`${nickname}.`));
  jar.set(KNOWN_COOKIE, [...prev, `${nickname}.${sign(nickname)}`].slice(-5).join(","), {
    httpOnly: true,
    sameSite: "lax",
    secure: true,
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  redirect(next);
}
