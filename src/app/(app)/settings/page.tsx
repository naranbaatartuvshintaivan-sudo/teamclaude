import { createClient } from "@/lib/supabase/server";
import { ApiKeys } from "@/components/ApiKeys";
import { ProfileForm } from "@/components/ProfileForm";
import { SetupCommands } from "@/components/SetupCommands";
import type { Profile } from "@/lib/types";

export default async function SettingsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const [{ data: keys }, { data: profile }] = await Promise.all([
    supabase.from("api_keys").select("id, name, prefix, last_used_at, revoked_at, created_at").order("created_at", { ascending: false }),
    supabase.from("profiles").select("*").eq("id", user!.id).single<Profile>(),
  ]);
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

  return (
    <div className="mx-auto max-w-3xl space-y-12 px-6 py-10">
      <section>
        <h1 className="font-serif text-3xl">Runner & API keys</h1>
        <p className="mt-1 mb-6 text-sm text-muted">
          Runner бол таны компьютер дээр ажиллах жижиг CLI. Танд ирсэн task-ыг аваад <b>таны өөрийн</b> Claude Code
          (<code>claude -p</code>)-оор гүйцэтгэж, report-ыг буцааж илгээнэ. Subscription хэзээ ч хуваалцагдахгүй.
          <br />
          🔑 Key = чиний нэр. Хэнд ч бүү өг — найз бүр өөрөө бүртгүүлээд өөрийн key-гээ энд үүсгэнэ.
        </p>
        <ApiKeys keys={keys ?? []} appUrl={appUrl} />
        <div className="mt-8 space-y-3 text-sm">
          <h2 className="font-serif text-xl">Runner-ийг яаж асаах вэ</h2>
          <p className="text-muted">
            <b className="text-fg">0.</b> Claude Code суулгаад өөрийн account-оор нэвтэр (нэг удаа):{" "}
            <code className="rounded bg-hover px-1.5 py-0.5 text-xs">npm i -g @anthropic-ai/claude-code</code> →{" "}
            <code className="rounded bg-hover px-1.5 py-0.5 text-xs">claude</code>
          </p>
          <p className="text-muted"><b className="text-fg">1.</b> Доорх 4 мөрийг ажиллуул. Login хийхэд browser нээгдэж <b>Зөвшөөрөх</b> товч гарна — key хуулах хэрэггүй. (Key-гээр холбох бол дээр Generate дар.)</p>
          <SetupCommands appUrl={appUrl} />
          <p className="text-xs text-muted">
            Runner асаалттай байхад танд ирсэн task шууд (≈2 секундэд) эхэлж, project хуудсан дээр Claude-ийн алхам бүр live харагдана.
            Claude Code-гүй бол task card дээрх <b>Prompt хуулах → Гаралт paste хийх</b> (manual mode)-оор оролцоно.
          </p>
        </div>
      </section>
      <section>
        <h2 className="mb-6 font-serif text-2xl">Профайл</h2>
        <ProfileForm profile={profile} />
      </section>
    </div>
  );
}
