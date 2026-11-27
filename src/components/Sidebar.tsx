"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FolderKanban, KeyRound, LogOut, Plus, Users } from "lucide-react";
import { Logo } from "./Logo";
import { Avatar } from "./Avatar";
import { signOut } from "@/app/actions";
import type { Profile } from "@/lib/types";

export function Sidebar({ profile, projects }: { profile: Profile; projects: { id: string; name: string; status: string }[] }) {
  const path = usePathname();
  const nav = [
    { href: "/projects", label: "Projects", icon: FolderKanban },
    { href: "/team", label: "Team", icon: Users },
    { href: "/settings", label: "Runner & API keys", icon: KeyRound },
  ];
  return (
    <aside className="hidden w-[260px] shrink-0 flex-col border-r border-border bg-sidebar md:flex">
      <div className="flex items-center gap-2 px-4 pt-4 pb-3">
        <Logo className="size-5" />
        <span className="font-serif text-lg">TeamClaude</span>
      </div>

      <div className="px-3">
        <Link href="/projects/new" className="flex items-center gap-2 rounded-xl px-2 py-2 text-sm font-medium text-accent hover:bg-hover">
          <span className="grid size-6 place-items-center rounded-full bg-accent text-white"><Plus className="size-4" /></span>
          New project
        </Link>
        <nav className="mt-2 space-y-0.5">
          {nav.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className={`flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm hover:bg-hover ${path === href ? "bg-hover" : ""}`}>
              <Icon className="size-4 text-muted" /> {label}
            </Link>
          ))}
        </nav>
      </div>

      <div className="mt-5 px-5 text-xs font-medium text-muted">Recents</div>
      <div className="mt-1 flex-1 space-y-0.5 overflow-y-auto px-3">
        {projects.map((p) => (
          <Link key={p.id} href={`/projects/${p.id}`} className={`block truncate rounded-lg px-2 py-1.5 text-sm hover:bg-hover ${path.startsWith(`/projects/${p.id}`) ? "bg-hover" : ""}`}>
            {p.name}
          </Link>
        ))}
      </div>

      <div className="flex items-center gap-2.5 border-t border-border p-3">
        <Avatar profile={profile} size={32} showStatus />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">{profile.display_name || profile.nickname}</div>
          <div className="truncate text-xs text-muted">@{profile.nickname}</div>
        </div>
        <form action={signOut}>
          <button className="btn-ghost p-2" title="Гарах"><LogOut className="size-4" /></button>
        </form>
      </div>
    </aside>
  );
}
