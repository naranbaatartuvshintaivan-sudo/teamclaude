"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { TaskEvent } from "@/lib/types";

const ICON: Record<TaskEvent["kind"], string> = { status: "•", text: "💬", tool: "🔧", error: "⚠️", result: "🏁" };
const TONE: Record<TaskEvent["kind"], string> = {
  status: "text-muted",
  text: "text-fg",
  tool: "font-mono text-[11px]",
  error: "text-red-500",
  result: "font-medium text-emerald-600 dark:text-emerald-400",
};

/** Runner-ийн Claude Code яг одоо юу хийж байгааг realtime-аар харуулна */
export function LiveLog({ taskId, live }: { taskId: string; live: boolean }) {
  const [events, setEvents] = useState<TaskEvent[] | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const supabase = createClient();
    let alive = true;
    supabase
      .from("task_events")
      .select("*")
      .eq("task_id", taskId)
      .order("id")
      .limit(500)
      .then(({ data }) => {
        if (!alive) return;
        setEvents((prev) => {
          const byId = new Map<number, TaskEvent>();
          for (const e of [...((data as TaskEvent[]) ?? []), ...(prev ?? [])]) byId.set(e.id, e);
          return [...byId.values()].sort((a, b) => a.id - b.id);
        });
      });
    if (!live) return () => { alive = false; };

    const ch = supabase
      .channel(`events:${taskId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "task_events", filter: `task_id=eq.${taskId}` }, (p) =>
        setEvents((prev) => [...(prev ?? []), p.new as TaskEvent]),
      )
      .subscribe();
    return () => {
      alive = false;
      supabase.removeChannel(ch);
    };
  }, [taskId, live]);

  // шинэ мөр ирэхэд доош гүйлгэнэ
  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [events?.length]);

  if (events === null) return <p className="mt-2 text-xs text-muted">Log ачаалж байна…</p>;
  if (events.length === 0)
    return <p className="mt-2 text-xs text-muted">{live ? "Runner task-ыг аваагүй байна. `node teamclaude.mjs run` асаалттай эсэхийг шалга." : "Log алга (хуучин runner)."}</p>;

  return (
    <div ref={box} className="mt-2 max-h-64 space-y-1 overflow-y-auto rounded-xl bg-hover p-3 text-xs">
      {events.map((e) => (
        <div key={e.id} className="flex gap-2">
          <span className="shrink-0 tabular-nums text-muted">{new Date(e.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span>
          <span className="shrink-0">{ICON[e.kind]}</span>
          <span className={`min-w-0 whitespace-pre-wrap break-words ${TONE[e.kind]}`}>{e.content}</span>
        </div>
      ))}
      {live && <div className="animate-pulse text-muted">▍</div>}
    </div>
  );
}
