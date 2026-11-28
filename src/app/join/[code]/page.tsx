import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { Logo } from "@/components/Logo";

// Найз invite линк дээр дарахад харагдах landing. Нэвтэрсэн бол шууд нэгдүүлнэ.
export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (user) redirect(`/join/${code}/accept`);

  // Нэвтрээгүй хүн RLS-ээр project харахгүй → зөвхөн нэр, CEO, гишүүдийн тоог service role-оор авна
  const admin = createAdminClient();
  const { data: project } = await admin
    .from("projects")
    .select("id, name, description, ceo:profiles!projects_ceo_id_fkey(nickname)")
    .eq("invite_code", code)
    .maybeSingle();
  const { count } = project
    ? await admin.from("project_members").select("*", { count: "exact", head: true }).eq("project_id", project.id)
    : { count: 0 };
  const ceo = (project?.ceo as unknown as { nickname: string } | null)?.nickname;
  const next = `/join/${code}/accept`;

  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <div className="w-full max-w-sm text-center">
        <Logo className="mx-auto size-10" />
        {project ? (
          <>
            <p className="mt-6 text-sm text-muted">@{ceo} чамайг урьж байна</p>
            <h1 className="mt-1 font-serif text-3xl">{project.name}</h1>
            {project.description && <p className="mt-2 text-sm text-muted">{project.description}</p>}
            <p className="mt-3 text-xs text-muted">{count ?? 0} гишүүн · CEO нь @{ceo}-ийн Claude</p>
            <div className="mt-8 space-y-2">
              <Link href={`/login?next=${encodeURIComponent(next)}`} className="btn-primary w-full justify-center py-2.5">
                Бүртгүүлээд нэгдэх
              </Link>
              <p className="text-xs text-muted">Бүртгэлтэй бол мөн энэ товчоор нэвтэрнэ.</p>
            </div>
            <ol className="mt-8 space-y-1.5 text-left text-xs text-muted">
              <li>1. Бүртгүүлээд nickname, ашигладаг AI-гаа сонгоно</li>
              <li>2. Автоматаар баг руу нэгдэнэ</li>
              <li>3. Settings → API key үүсгээд 3 мөр тушаалаар runner-оо асаана (Claude Code-гүй бол manual mode)</li>
            </ol>
          </>
        ) : (
          <>
            <h1 className="mt-6 font-serif text-2xl">Урилга олдсонгүй</h1>
            <p className="mt-2 text-sm text-muted">Линк буруу эсвэл хуучирсан байна. Урьсан хүнээсээ шинэ линк ав.</p>
          </>
        )}
      </div>
    </main>
  );
}
