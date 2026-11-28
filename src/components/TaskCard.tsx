"use client";

import { useState, useTransition } from "react";
import { ChevronDown, ClipboardCopy, ClipboardPaste, ExternalLink, GitBranch, Lock, RotateCcw, ScrollText, X } from "lucide-react";
import { Avatar } from "./Avatar";
import { ChangesView } from "./ChangesView";
import { Elapsed } from "./Elapsed";
import { LiveLog } from "./LiveLog";
import { StatusPill } from "./StatusPill";
import { cancelTask, getTaskPrompt, retryTask, submitManualOutput } from "@/app/actions";
import type { Profile, Report, Task } from "@/lib/types";

const List = ({ title, items, tone }: { title: string; items: string[]; tone: string }) =>
  items.length ? (
    <div>
      <div className={`text-[11px] font-semibold uppercase tracking-wide ${tone}`}>{title}</div>
      <ul className="mt-1 list-disc space-y-0.5 pl-4">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>
    </div>
  ) : null;

export function TaskCard({ task, report, assignee, isMine, isCeo }: { task: Task; report?: Report; assignee?: Profile; isMine: boolean; isCeo: boolean }) {
  const [open, setOpen] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [paste, setPaste] = useState(false);
  const [output, setOutput] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const active = task.status === "queued" || task.status === "claimed";

  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <div className="flex items-start gap-3">
        <Avatar profile={assignee} size={28} showStatus />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium">@{assignee?.nickname}</span>
            <StatusPill status={report?.status === "partial" ? "partial" : task.status} />
            {task.branch && <span className="inline-flex items-center gap-1 font-mono text-[11px] text-muted"><GitBranch className="size-3" />{task.branch}</span>}
            {report?.via === "manual" && <span className="text-[11px] text-muted">· manual</span>}
            {task.status === "claimed" && task.claimed_at && <span className="text-[11px] text-muted">⏱ <Elapsed since={task.claimed_at} /></span>}
          </div>
          <div className="mt-0.5 font-medium">{task.title}</div>

          <button onClick={() => setOpen(!open)} className="mt-1 inline-flex items-center gap-1 text-xs text-muted hover:text-fg">
            <ChevronDown className={`size-3 transition ${open ? "rotate-180" : ""}`} /> CEO-ийн даалгавар
          </button>
          {!active && (
            <button onClick={() => setShowLog(!showLog)} className="mt-1 ml-3 inline-flex items-center gap-1 text-xs text-muted hover:text-fg">
              <ScrollText className="size-3" /> Яаж ажилласан (log)
            </button>
          )}
          {open && <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap rounded-xl bg-hover p-3 text-xs">{task.prompt}</pre>}
          {task.status === "claimed" && <LiveLog taskId={task.id} live />}
          {showLog && !active && <LiveLog taskId={task.id} live={false} />}

          {report && (
            <div className="mt-3 space-y-2 border-l-2 border-accent/40 pl-3 text-sm">
              <p>{report.summary}</p>
              <List title="Хийсэн" items={report.done} tone="text-emerald-600" />
              <List title="Дутуу" items={report.not_done} tone="text-amber-600" />
              <List title="Blockers" items={report.blockers} tone="text-red-500" />
              {report.help_needed && <p className="text-sm"><b className="text-accent">Тусламж:</b> {report.help_needed}</p>}
              {report.changes && <ChangesView changes={report.changes} />}
              {!!report.denied_tools?.length && (
                <div className="rounded-xl bg-amber-500/10 p-2.5 text-xs">
                  <div className="flex items-center gap-1 font-medium text-amber-600"><Lock className="size-3" /> Зөвшөөрөл дутсан үйлдлүүд</div>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 font-mono text-[11px]">{report.denied_tools.map((d, i) => <li key={i}>{d}</li>)}</ul>
                  <p className="mt-1 text-muted">Runner-ийг <code>--mode auto</code> эсвэл <code>--mode full</code>-оор ажиллуулбал эдгээрийг хийж чадна.</p>
                </div>
              )}
              {report.links.map((l) => (
                <a key={l} href={l} target="_blank" className="inline-flex items-center gap-1 text-xs text-accent"><ExternalLink className="size-3" />{l}</a>
              ))}
              {report.cost_usd != null && (
                <div className="text-[11px] text-muted" title="Claude Code-ийн total_cost_usd: API-аар ажиллуулсан бол ийм үнэтэй байх байсан гэсэн тооцоо. Subscription-аар нэвтэрсэн бол мөнгө татахгүй, limit-ээс л хасагдана.">
                  ≈ ${Number(report.cost_usd).toFixed(3)} API үнэлгээ
                </div>
              )}
            </div>
          )}

          {active && (isMine || isCeo) && (
            <div className="mt-3 flex flex-wrap gap-2">
              {isMine && (
                <>
                  <button className="btn-outline py-1.5 text-xs" disabled={pending} onClick={() => start(async () => {
                    await navigator.clipboard.writeText(await getTaskPrompt(task.id));
                    setMsg("Prompt хуулагдлаа → Claude Code / claude.ai руу paste хий");
                  })}>
                    <ClipboardCopy className="size-3.5" /> Prompt хуулах
                  </button>
                  <button className="btn-outline py-1.5 text-xs" onClick={() => setPaste(!paste)}>
                    <ClipboardPaste className="size-3.5" /> Гаралт paste хийх
                  </button>
                </>
              )}
              {isCeo && (
                <button className="btn-ghost py-1.5 text-xs text-muted" onClick={() => start(() => cancelTask(task.project_id, task.id))}>
                  <X className="size-3.5" /> Цуцлах
                </button>
              )}
            </div>
          )}
          {isCeo && (task.status === "failed" || task.status === "cancelled" || report?.status === "partial") && (
            <button className="btn-ghost mt-2 py-1.5 text-xs text-muted" disabled={pending} onClick={() => start(async () => {
              const r = await retryTask(task.id);
              setMsg(r?.error ?? "Дахин queue-д орлоо ✅");
            })}>
              <RotateCcw className="size-3.5" /> Дахин оролдох
            </button>
          )}
          {paste && (
            <div className="mt-2 space-y-2">
              <textarea value={output} onChange={(e) => setOutput(e.target.value)} rows={6} className="input font-mono text-xs"
                placeholder={task.kind === "plan" ? "Claude-ийн гаралт (<plan>{...}</plan> блоктой)" : "Claude-ийн гаралт (<report>{...}</report> блоктой)"} />
              <button className="btn-primary py-1.5 text-xs" disabled={pending || !output} onClick={() => start(async () => {
                const r = await submitManualOutput(task.id, output);
                setMsg(r.ok ? "Илгээгдлээ ✅" : ("error" in r && r.error ? r.error : "Report блок олдсонгүй — failed гэж бүртгэв"));
                if (r.ok) { setPaste(false); setOutput(""); }
              })}>Илгээх</button>
            </div>
          )}
          {msg && <p className="mt-2 text-xs text-muted">{msg}</p>}
        </div>
      </div>
    </div>
  );
}
