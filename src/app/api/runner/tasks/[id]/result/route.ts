import { z } from "zod";
import { authenticateRunner, unauthorized } from "@/lib/apikey";
import { ingestOutput } from "@/lib/ingest";
import type { Task } from "@/lib/types";

const Body = z.object({
  output: z.string().max(500_000),
  cost_usd: z.number().nullish(),
  is_error: z.boolean().optional(),
});

// POST /api/runner/tasks/:id/result — runner Claude-ийн гаралтыг илгээнэ
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authenticateRunner(req);
  if (!auth) return unauthorized();
  const { id } = await params;

  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: body.error.flatten() }, { status: 400 });

  const { data: task } = await auth.admin.from("tasks").select("*").eq("id", id).single<Task>();
  if (!task) return Response.json({ error: "Task not found" }, { status: 404 });
  if (task.assignee_id !== auth.userId) return Response.json({ error: "Энэ task чинийх биш" }, { status: 403 });
  if (task.status !== "claimed") return Response.json({ error: `Task status: ${task.status}` }, { status: 409 });

  try {
    const result = await ingestOutput(auth.admin, task, auth.userId, body.data.output, {
      via: "runner",
      costUsd: body.data.cost_usd,
      isError: body.data.is_error,
    });
    return Response.json(result, { status: result.ok ? 200 : 422 });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
