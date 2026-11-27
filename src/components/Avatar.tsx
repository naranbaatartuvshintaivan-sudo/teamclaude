import type { Profile } from "@/lib/types";
import { isOnline } from "@/lib/types";

const COLORS = ["#d97757", "#6a9bcc", "#788c5d", "#b07cc6", "#c9a227", "#5f8f8b"];

export function Avatar({ profile, size = 28, showStatus = false }: { profile?: Pick<Profile, "nickname" | "avatar_url" | "last_seen_at"> | null; size?: number; showStatus?: boolean }) {
  const nick = profile?.nickname ?? "?";
  const color = COLORS[[...nick].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length];
  return (
    <span className="relative inline-flex shrink-0" style={{ width: size, height: size }}>
      {profile?.avatar_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={profile.avatar_url} alt={nick} className="size-full rounded-full object-cover" />
      ) : (
        <span className="grid size-full place-items-center rounded-full text-xs font-semibold text-white" style={{ background: color, fontSize: size * 0.42 }}>
          {nick[0]?.toUpperCase()}
        </span>
      )}
      {showStatus && (
        <span
          title={isOnline(profile) ? "Runner online" : "Runner offline"}
          className={`absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full border-2 border-[var(--sidebar)] ${isOnline(profile) ? "bg-emerald-500" : "bg-zinc-400"}`}
        />
      )}
    </span>
  );
}
