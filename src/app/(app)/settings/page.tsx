import { createClient } from "@/lib/supabase/server";
import { ApiKeys } from "@/components/ApiKeys";
import { ProfileForm } from "@/components/ProfileForm";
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
        </p>
        <ApiKeys keys={keys ?? []} appUrl={appUrl} />
        <div className="mt-6 rounded-xl bg-hover p-4 font-mono text-xs leading-6">
          <div className="text-muted"># 1. Claude Code суулгаад өөрийн account-оор нэвтэр</div>
          <div>npm i -g @anthropic-ai/claude-code && claude</div>
          <div className="text-muted"># 2. Runner суулгах (repo-ийн runner/ folder)</div>
          <div>cd runner &amp;&amp; npm i &amp;&amp; npm run build &amp;&amp; npm link</div>
          <div className="text-muted"># 3. Runner холбох</div>
          <div>teamclaude login --url {appUrl} --key tc_live_…</div>
          <div className="text-muted"># 4. Task хүлээж эхлэх (Ctrl+C зогсооно)</div>
          <div>teamclaude run</div>
        </div>
      </section>
      <section>
        <h2 className="mb-6 font-serif text-2xl">Профайл</h2>
        <ProfileForm profile={profile} />
      </section>
    </div>
  );
}
