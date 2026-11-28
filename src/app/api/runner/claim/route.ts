import type { SupabaseClient } from "@supabase/supabase-js";
import { authenticateRunner, unauthorized } from "@/lib/apikey";
import { buildPrompt } from "@/lib/orchestrator";
import type { Task } from "@/lib/types";

// Long-poll: task ирэх хүртэл server талд хүлээнэ → runner 15с polling хийх шаардлагагүй, task шууд эхэлнэ
export const maxDuration = 60;
const MAX_WAIT_S = 25;
const STEP_MS = 1500;

const slugify = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "project";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function claimOnce(admin: SupabaseClient, userId: string) {
  const { data, error } = await admin.rpc("claim_next_task", { p_user: userId });
  if (error) throw new Error(error.message);
  return (data as Task[] | null)?.[0] ?? null;
}

// POST /api/runner/claim?wait=25 → дараагийн task (wait секунд дотор ирэхгүй бол { task: null })
export async function POST(req: Request) {
  const auth = await authenticateRunner(req);
  if (!auth) return unauthorized();
  const { admin, userId } = auth;

  const wait = Math.min(Math.max(Number(new URL(req.url).searchParams.get("wait") ?? 0) || 0, 0), MAX_WAIT_S);
  const deadline = Date.now() + wait * 1000;

  let task: Task | null = null;
  try {
    task = await claimOnce(admin, userId);
    while (!task && Date.now() + STEP_MS < deadline && !req.signal.aborted) {
      await sleep(STEP_MS);
      task = await claimOnce(admin, userId);
    }
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
  if (!task) return Response.json({ task: null, waited: wait });

  const [{ data: project }, { data: me }] = await Promise.all([
    admin.from("projects").select("id, name, repo_url, base_branch").eq("id", task.project_id).single(),
    admin.from("profiles").select("nickname").eq("id", userId).single(),
  ]);

  const prompt = await buildPrompt(admin, task);
  await admin.from("task_events").insert({
    task_id: task.id,
    project_id: task.project_id,
    kind: "status",
    content: `@${me?.nickname ?? "runner"}-ийн runner task-ыг авлаа`,
  });

  return Response.json({
    task: { id: task.id, kind: task.kind, title: task.title, round: task.round },
    prompt,
    project: { ...project, slug: `${slugify(project!.name)}-${project!.id.slice(0, 6)}` },
    // plan task дээр branch хэрэггүй (CEO код бичихгүй)
    branch: task.kind === "work" ? task.branch || `tc/r${task.round}-${me?.nickname ?? "worker"}` : null,
  });
}
