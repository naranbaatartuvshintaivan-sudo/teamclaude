import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

// GET /join/:code/accept — нэвтэрсэн + профайлтай бол project-д нэгдүүлээд project руу шилжүүлнэ
export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const { origin } = new URL(request.url);
  const self = `/join/${code}/accept`;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return NextResponse.redirect(`${origin}/login?next=${encodeURIComponent(self)}`);

  const { data: profile } = await supabase.from("profiles").select("id").eq("id", user.id).maybeSingle();
  if (!profile) {
    // Эхлээд профайл → saveProfile энэ cookie-г уншаад энд буцаана
    const res = NextResponse.redirect(`${origin}/onboarding`);
    res.cookies.set("tc_next", self, { path: "/", maxAge: 3600, sameSite: "lax" });
    return res;
  }

  const { data: projectId, error } = await supabase.rpc("join_project", { code });
  const res = error
    ? NextResponse.redirect(`${origin}/projects?error=${encodeURIComponent(error.message)}`)
    : NextResponse.redirect(`${origin}/projects/${projectId}?joined=1`);
  res.cookies.delete("tc_next");
  return res;
}
