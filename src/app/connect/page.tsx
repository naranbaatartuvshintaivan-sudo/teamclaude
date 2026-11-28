import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Logo } from "@/components/Logo";
import { ConnectApprove } from "@/components/ConnectApprove";

// `node teamclaude.mjs login` нээдэг хуудас: энэ компьютерийн runner-ийг account-д холбоно
export default async function ConnectPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { h = "", p = "", n = "" } = await searchParams;
  const valid = /^[0-9a-f]{64}$/.test(h) && /^tc_live_[A-Za-z0-9]{6}$/.test(p);

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/connect?h=${h}&p=${p}&n=${encodeURIComponent(n)}`)}`);
  const { data: profile } = await supabase.from("profiles").select("nickname").eq("id", user.id).maybeSingle();

  const code = `${h.slice(0, 4)}-${h.slice(4, 8)}`.toUpperCase();
  const device = n.slice(0, 40) || "энэ компьютер";

  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <div className="w-full max-w-sm text-center">
        <Logo className="mx-auto size-10" />
        {!valid ? (
          <>
            <h1 className="mt-6 font-serif text-2xl">Линк буруу байна</h1>
            <p className="mt-2 text-sm text-muted">Терминал дээр <code>node teamclaude.mjs login</code>-ийг дахин ажиллуул.</p>
          </>
        ) : !profile ? (
          <>
            <h1 className="mt-6 font-serif text-2xl">Эхлээд профайлаа үүсгэ</h1>
            <p className="mt-2 text-sm text-muted">Дараа нь терминал дээрх линк рүү буцаж ороорой (runner 10 минут хүлээнэ).</p>
            <Link href="/onboarding" className="btn-primary mt-6 w-full justify-center py-2.5">Профайл үүсгэх</Link>
          </>
        ) : (
          <>
            <h1 className="mt-6 font-serif text-3xl">Компьютер холбох</h1>
            <p className="mt-2 text-sm text-muted">
              <b className="text-fg">{device}</b> дээрх runner <b className="text-fg">@{profile.nickname}</b>-ийн нэрээр task авч,
              таны Claude Code-оор ажиллана.
            </p>
            <div className="mt-6 rounded-xl bg-hover p-4">
              <div className="text-xs text-muted">Шалгах код — терминал дээрхтэй ижил үү?</div>
              <div className="mt-1 font-mono text-2xl tracking-widest">{code}</div>
            </div>
            <ConnectApprove hash={h} prefix={p} name={device} />
            <p className="mt-4 text-[11px] text-muted">
              ⚠️ Зөвхөн <b>өөрийн</b> терминалаас нээгдсэн линк бол зөвшөөр. Хэн нэгэн танд энэ линкийг явуулсан бол бүү дар.
            </p>
          </>
        )}
      </div>
    </main>
  );
}
