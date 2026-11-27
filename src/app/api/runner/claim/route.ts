import { authenticateRunner, unauthorized } from "@/lib/apikey";
import { buildPrompt } from "@/lib/orchestrator";
import type { Task } from "@/lib/types";

const slugify = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "project";

// POST /api/runner/claim → дараагийн task (байхгүй бол { task: null })
export async function POST(req: Request) {
  const auth = await authenticateRunner(req);
  if (!auth) return unauthorized();
  const { admin, userId } = auth;

  const { data, error } = await admin.rpc("claim_next_task", { p_user: userId });
  if (error) return Response.json({ error: error.message }, { status: 500 });
  const task = (data as Task[] | null)?.[0];
  if (!task) return Response.json({ task: null });

  const { data: project } = await admin
    .from("projects")
    .select("id, name, repo_url, base_branch")
    .eq("id", task.project_id)
    .single();
  const { data: me } = await admin.from("profiles").select("nickname").eq("id", userId).single();

  const prompt = await buildPrompt(admin, task);
  return Response.json({
    task: { id: task.id, kind: task.kind, title: task.title, round: task.round },
    prompt,
    project: { ...project, slug: `${slugify(project!.name)}-${project!.id.slice(0, 6)}` },
    // plan task дээр branch хэрэггүй (CEO код бичихгүй)
    branch: task.kind === "work" ? task.branch || `tc/r${task.round}-${me?.nickname ?? "worker"}` : null,
  });
}
