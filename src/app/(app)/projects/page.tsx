import Link from "next/link";
import { Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { JoinForm } from "@/components/JoinForm";

export default async function ProjectsPage() {
  const supabase = await createClient();
  const { data: projects } = await supabase
    .from("projects")
    .select("id, name, description, round, status, created_at, project_members(count)")
    .order("created_at", { ascending: false });

  return (
    <div className="mx-auto max-w-5xl px-6 py-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-serif text-3xl">Projects</h1>
        <div className="flex gap-2">
          <JoinForm />
          <Link href="/projects/new" className="btn-primary"><Plus className="size-4" /> New project</Link>
        </div>
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        {projects?.map((p) => (
          <Link key={p.id} href={`/projects/${p.id}`} className="group rounded-2xl border border-border bg-card p-5 transition hover:border-accent/40 hover:shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="font-medium">{p.name}</h2>
              <span className="text-xs text-muted">{p.status === "completed" ? "✅ дууссан" : `Round ${p.round}`}</span>
            </div>
            <p className="mt-1 line-clamp-2 text-sm text-muted">{p.description || "Тайлбаргүй"}</p>
            <p className="mt-4 text-xs text-muted">
              {(p.project_members as unknown as { count: number }[])[0]?.count ?? 0} гишүүн · {new Date(p.created_at).toLocaleDateString()}
            </p>
          </Link>
        ))}
        {!projects?.length && (
          <div className="col-span-full rounded-2xl border border-dashed border-border p-10 text-center text-sm text-muted">
            Project алга. Шинээр үүсгэ эсвэл найзынхаа invite code-оор нэгд.
          </div>
        )}
      </div>
    </div>
  );
}
