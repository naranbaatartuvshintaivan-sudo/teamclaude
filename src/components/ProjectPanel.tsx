"use client";

import { useEffect, useState, useTransition } from "react";
import { Copy, Crown, Trash2 } from "lucide-react";
import { Avatar } from "./Avatar";
import { addMemory, deleteMemory, setCeo, updateMember, updateProject } from "@/app/actions";
import type { Member, Memory, Profile, Project } from "@/lib/types";

type Tab = "instructions" | "memory" | "team";

export function ProjectPanel({ project, members, memories, me }: { project: Project; members: (Member & { profile: Profile })[]; memories: Memory[]; me: string }) {
  const [tab, setTab] = useState<Tab>(members.length <= 1 ? "team" : "instructions");
  const [pending, start] = useTransition();
  const isCeo = project.ceo_id === me || project.owner_id === me;
  const [instructions, setInstructions] = useState(project.instructions);
  const [repo, setRepo] = useState(project.repo_url ?? "");
  const [mem, setMem] = useState("");
  const [kind, setKind] = useState("fact");

  return (
    <aside className="hidden w-[340px] shrink-0 flex-col border-l border-border bg-sidebar lg:flex">
      <div className="flex gap-1 border-b border-border p-2">
        {(["instructions", "memory", "team"] as Tab[]).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`flex-1 rounded-lg py-1.5 text-xs font-medium capitalize ${tab === t ? "bg-card shadow-sm" : "text-muted hover:bg-hover"}`}>
            {t === "memory" ? `memory (${memories.filter((m) => m.kind !== "goal").length})` : t === "team" ? `team (${members.length})` : t}
          </button>
        ))}
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4 text-sm">
        {tab === "instructions" && (
          <>
            <div>
              <label className="label">Instructions — бүх agent-ийн prompt-д орно</label>
              <textarea value={instructions} onChange={(e) => setInstructions(e.target.value)} disabled={!isCeo} rows={14} className="input font-mono text-xs" />
            </div>
            <div>
              <label className="label">Repo</label>
              <input value={repo} onChange={(e) => setRepo(e.target.value)} disabled={!isCeo} className="input text-xs" placeholder="https://github.com/…" />
            </div>
            {isCeo && (
              <div className="flex gap-2">
                <button className="btn-primary py-1.5 text-xs" disabled={pending} onClick={() => start(async () => { await updateProject(project.id, { instructions, repo_url: repo || null }); })}>Хадгалах</button>
                <button className="btn-outline py-1.5 text-xs" onClick={() => start(async () => { await updateProject(project.id, { status: project.status === "paused" ? "active" : "paused" }); })}>
                  {project.status === "paused" ? "▶ Үргэлжлүүлэх" : "⏸ Түр зогсоох"}
                </button>
              </div>
            )}
          </>
        )}

        {tab === "memory" && (
          <>
            <div className="space-y-2">
              <textarea value={mem} onChange={(e) => setMem(e.target.value)} rows={3} className="input text-xs" placeholder="Багийн бүх agent мэдэх ёстой зүйл…" />
              <div className="flex gap-2">
                <select value={kind} onChange={(e) => setKind(e.target.value)} className="input w-auto py-1.5 text-xs">
                  <option value="fact">fact</option><option value="decision">decision</option><option value="note">note</option>
                </select>
                <button className="btn-primary py-1.5 text-xs" disabled={pending || !mem.trim()} onClick={() => start(async () => { await addMemory(project.id, kind, mem); setMem(""); })}>Нэмэх</button>
              </div>
            </div>
            <ul className="space-y-2">
              {memories.filter((m) => m.kind !== "goal").slice().reverse().map((m) => (
                <li key={m.id} className="group rounded-xl border border-border bg-card p-2.5">
                  <div className="flex items-center justify-between text-[11px] text-muted">
                    <span>{m.kind} · {m.source}</span>
                    {(isCeo || m.author_id === me) && (
                      <button onClick={() => start(() => deleteMemory(project.id, m.id))} className="opacity-0 group-hover:opacity-100"><Trash2 className="size-3" /></button>
                    )}
                  </div>
                  <p className="mt-1 text-xs whitespace-pre-wrap">{m.content}</p>
                </li>
              ))}
            </ul>
          </>
        )}

        {tab === "team" && (
          <>
            <InviteBox code={project.invite_code} />
            <ul className="space-y-2">
              {members.map((m) => (
                <li key={m.user_id} className={`rounded-xl border border-border bg-card p-3 ${m.active ? "" : "opacity-60"}`}>
                  <div className="flex items-center gap-2.5">
                    <Avatar profile={m.profile} size={30} showStatus />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-sm font-medium">
                        @{m.profile.nickname}{m.role === "ceo" && <Crown className="size-3.5 text-accent" />}
                      </div>
                      <div className="truncate text-[11px] text-muted">{m.profile.ai_tools.join(" · ") || "—"}</div>
                    </div>
                  </div>
                  {isCeo ? (
                    <div className="mt-2 flex items-center gap-2">
                      <input defaultValue={m.specialty ?? ""} placeholder="specialty: frontend…" className="input py-1 text-xs"
                        onBlur={(e) => e.target.value !== (m.specialty ?? "") && start(async () => { await updateMember(project.id, m.user_id, { specialty: e.target.value || null }); })} />
                      <label className="flex shrink-0 items-center gap-1 text-[11px] text-muted">
                        <input type="checkbox" checked={m.active} onChange={(e) => start(async () => { await updateMember(project.id, m.user_id, { active: e.target.checked }); })} /> active
                      </label>
                    </div>
                  ) : (
                    m.specialty && <div className="mt-1 text-[11px] text-muted">{m.specialty}</div>
                  )}
                  {project.owner_id === me && m.role !== "ceo" && (
                    <button className="mt-2 text-[11px] text-accent" onClick={() => start(async () => { await setCeo(project.id, m.user_id); })}>CEO болгох</button>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </aside>
  );
}

/** Invite линк: найз дарахад бүртгүүлээд шууд нэгдэнэ */
function InviteBox({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  const link = `${origin}/join/${code}`;
  const copy = async () => {
    await navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <div className="rounded-xl border border-accent/40 bg-accent/5 p-3">
      <div className="label">Найзаа урих — энэ линкийг явуул</div>
      <button onClick={copy} className="btn-primary mt-1 w-full justify-center py-2 text-xs">
        <Copy className="size-3.5" /> {copied ? "Хуулагдлаа ✅" : "Invite линк хуулах"}
      </button>
      <div className="mt-2 truncate font-mono text-[11px] text-muted">{link}</div>
      <div className="mt-1 text-[11px] text-muted">эсвэл код: <code className="tracking-widest">{code}</code></div>
    </div>
  );
}
