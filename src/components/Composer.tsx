"use client";

import { useState, useTransition } from "react";
import { ArrowUp } from "lucide-react";
import { postGoal } from "@/app/actions";

export function Composer({ projectId, busy }: { projectId: string; busy: boolean }) {
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  const send = () =>
    start(async () => {
      await postGoal(projectId, text);
      setText("");
    });
  return (
    <div className="rounded-2xl border border-border bg-card p-3 shadow-sm focus-within:border-accent/50">
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && text.trim()) { e.preventDefault(); send(); } }}
        rows={2}
        placeholder="Багт зорилго, чиглэл өг… (жишээ: Монгол хэлтэй chatbot-ын MVP — chat UI, Supabase history, streaming)"
        className="w-full resize-none bg-transparent text-[15px] outline-none placeholder:text-muted"
      />
      <div className="flex items-center justify-between">
        <span className="text-xs text-muted">
          {busy ? "Round явж байна — дуусахаар CEO энэ мессежийг уншина" : "Илгээхэд CEO agent шууд төлөвлөж эхэлнэ"}
        </span>
        <button onClick={send} disabled={pending || !text.trim()} className="grid size-8 place-items-center rounded-lg bg-accent text-white disabled:opacity-40">
          <ArrowUp className="size-4" />
        </button>
      </div>
    </div>
  );
}
