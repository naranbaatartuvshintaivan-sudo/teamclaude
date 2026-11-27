"use client";

import { Sparkles } from "lucide-react";
import { Avatar } from "./Avatar";
import { TaskCard } from "./TaskCard";
import type { Profile, Report, Task } from "@/lib/types";

/** CEO-ийн planning task → Claude-ийн хариу шиг харагдах мессеж */
export function CeoMessage({ task, report, ceo, isMine }: { task: Task; report?: Report; ceo?: Profile; isMine: boolean }) {
  if (task.status === "done" && report) {
    return (
      <div className="flex gap-3">
        <Avatar profile={ceo} size={28} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-xs text-muted">
            <Sparkles className="size-3.5 text-accent" /> CEO · @{ceo?.nickname} · Round {task.round + 1} төлөвлөгөө
          </div>
          <p className="mt-1.5 font-serif text-[17px] leading-relaxed whitespace-pre-wrap">{report.summary}</p>
        </div>
      </div>
    );
  }
  return <TaskCard task={task} report={report} assignee={ceo} isMine={isMine} isCeo={false} />;
}
