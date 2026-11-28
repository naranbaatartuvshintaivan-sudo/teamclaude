"use client";

import { useState } from "react";
import { ChevronDown, FileDiff } from "lucide-react";

/** Runner-ийн илгээсэн git diff: файлын жагсаалт + patch (өнгөтэй) */
export function ChangesView({ changes }: { changes: string }) {
  const [open, setOpen] = useState(false);
  const files = /# files\n([\s\S]*?)(\n\n# |$)/.exec(changes)?.[1] ?? "";
  const commits = /# commits\n([\s\S]*?)(\n\n# |$)/.exec(changes)?.[1] ?? "";
  const diff = changes.split("# diff\n")[1] ?? "";
  const summary = files.trim().split("\n").at(-1)?.trim();

  return (
    <div className="rounded-xl border border-border">
      <button onClick={() => setOpen(!open)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs">
        <FileDiff className="size-3.5 text-accent" />
        <span className="font-medium">Өөрчлөгдсөн файлууд</span>
        <span className="truncate text-muted">{summary}</span>
        <ChevronDown className={`ml-auto size-3 shrink-0 transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="space-y-2 border-t border-border p-3">
          {commits && <pre className="whitespace-pre-wrap font-mono text-[11px] text-muted">{commits}</pre>}
          <pre className="whitespace-pre-wrap font-mono text-[11px]">{files}</pre>
          {diff && (
            <pre className="max-h-96 overflow-auto rounded-lg bg-hover p-2 font-mono text-[11px] leading-relaxed">
              {diff.split("\n").map((l, i) => (
                <div
                  key={i}
                  className={
                    l.startsWith("+") && !l.startsWith("+++") ? "text-emerald-600 dark:text-emerald-400"
                    : l.startsWith("-") && !l.startsWith("---") ? "text-red-500"
                    : l.startsWith("@@") ? "text-accent"
                    : l.startsWith("diff --git") ? "mt-2 font-semibold"
                    : ""
                  }
                >
                  {l || " "}
                </div>
              ))}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}
