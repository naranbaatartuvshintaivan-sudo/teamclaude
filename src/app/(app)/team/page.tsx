import { createClient } from "@/lib/supabase/server";
import { Avatar } from "@/components/Avatar";
import { isOnline, type Profile } from "@/lib/types";

export default async function TeamPage() {
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("*").order("last_seen_at", { ascending: false, nullsFirst: false });
  const people = (data ?? []) as Profile[];
  return (
    <div className="mx-auto max-w-5xl px-6 py-10">
      <h1 className="font-serif text-3xl">Team</h1>
      <p className="mt-1 text-sm text-muted">Бүртгэлтэй бүх хүн, ямар AI ашигладаг, runner online эсэх.</p>
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {people.map((p) => (
          <div key={p.id} className="rounded-2xl border border-border bg-card p-5">
            <div className="flex items-center gap-3">
              <Avatar profile={p} size={40} showStatus />
              <div className="min-w-0">
                <div className="truncate font-medium">{p.display_name || p.nickname}</div>
                <div className="text-xs text-muted">@{p.nickname} · {isOnline(p) ? "runner online" : "offline"}</div>
              </div>
            </div>
            {p.bio && <p className="mt-3 text-sm text-muted">{p.bio}</p>}
            <div className="mt-3 flex flex-wrap gap-1.5">
              {p.ai_tools.map((t) => (
                <span key={t} className="rounded-full bg-hover px-2.5 py-0.5 text-xs">{t}</span>
              ))}
            </div>
            {p.github_username && <a href={`https://github.com/${p.github_username}`} className="mt-3 block text-xs text-accent" target="_blank">github.com/{p.github_username}</a>}
          </div>
        ))}
      </div>
    </div>
  );
}
