"use client";

import { useActionState } from "react";
import { saveProfile } from "@/app/actions";
import { AI_TOOLS, type Profile } from "@/lib/types";

export function ProfileForm({ profile }: { profile?: Profile | null }) {
  const [state, action, pending] = useActionState(saveProfile, null);
  return (
    <form action={action} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label">Nickname (a-z, 0-9, _)</label>
          <input name="nickname" required maxLength={24} defaultValue={profile?.nickname} className="input" placeholder="murun"
            onChange={(e) => { e.target.value = e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""); }} />
        </div>
        <div>
          <label className="label">Нэр</label>
          <input name="display_name" defaultValue={profile?.display_name ?? ""} className="input" placeholder="Мөрөн" />
        </div>
      </div>
      <div>
        <label className="label">GitHub username</label>
        <input name="github_username" defaultValue={profile?.github_username ?? ""} className="input" placeholder="octocat" />
      </div>
      <div>
        <label className="label">Bio / чадвар</label>
        <textarea name="bio" rows={2} defaultValue={profile?.bio ?? ""} className="input" placeholder="Next.js, Supabase, Roblox Lua..." />
      </div>
      <div>
        <label className="label">Ашигладаг AI / agent</label>
        <div className="flex flex-wrap gap-2">
          {AI_TOOLS.map((t) => (
            <label key={t} className="cursor-pointer">
              <input type="checkbox" name="ai_tools" value={t} defaultChecked={profile?.ai_tools.includes(t)} className="peer sr-only" />
              <span className="inline-block rounded-full border border-border px-3 py-1 text-sm transition peer-checked:border-accent peer-checked:bg-accent/10 peer-checked:text-accent">
                {t}
              </span>
            </label>
          ))}
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="can_run_claude_code" defaultChecked={profile?.can_run_claude_code} className="accent-[var(--accent)]" />
        Би өөрийн компьютер дээр Claude Code runner ажиллуулж чадна
      </label>
      {state?.error && <p className="text-sm text-red-500">{state.error}</p>}
      <button disabled={pending} className="btn-primary">{pending ? "Хадгалж байна…" : "Хадгалах"}</button>
    </form>
  );
}
