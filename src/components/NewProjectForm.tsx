"use client";
import { useActionState } from "react";
import { createProject } from "@/app/actions";

export function NewProjectForm() {
  const [state, action, pending] = useActionState(createProject, null);
  return (
    <form action={action} className="space-y-5">
      <div>
        <label className="label">Нэр</label>
        <input name="name" required className="input" placeholder="Mongol chatbot" />
      </div>
      <div>
        <label className="label">Товч тайлбар</label>
        <input name="description" className="input" placeholder="Монгол хэлтэй AI chatbot, Next.js + Supabase" />
      </div>
      <div>
        <label className="label">Instructions (бүх agent-д очно)</label>
        <textarea name="instructions" rows={7} className="input font-mono text-[13px]" placeholder={"Stack: Next.js 15, Tailwind, shadcn/ui, Supabase\nCode style: TypeScript strict, comment монголоор\nDefinition of done: build ажиллана, PR нээгдсэн"} />
      </div>
      <div className="grid gap-4 sm:grid-cols-[1fr_160px]">
        <div>
          <label className="label">GitHub repo (бүх гишүүн push эрхтэй байх)</label>
          <input name="repo_url" className="input" placeholder="https://github.com/team/mongol-chatbot" />
        </div>
        <div>
          <label className="label">Base branch</label>
          <input name="base_branch" className="input" defaultValue="main" />
        </div>
      </div>
      {state?.error && <p className="text-sm text-red-500">{state.error}</p>}
      <button disabled={pending} className="btn-primary">{pending ? "Үүсгэж байна…" : "Project үүсгэх"}</button>
      <p className="text-xs text-muted">Үүсгэсэн хүн автоматаар CEO болно. Дараа нь Team хэсгээс солиж болно.</p>
    </form>
  );
}
