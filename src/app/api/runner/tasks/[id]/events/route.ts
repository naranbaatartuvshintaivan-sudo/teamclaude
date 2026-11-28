import { z } from "zod";
import { authenticateRunner, unauthorized } from "@/lib/apikey";

const Body = z.object({
  events: z
    .array(z.object({ kind: z.enum(["status", "text", "tool", "error", "result"]), content: z.string() }))
    .max(100),
});

// POST /api/runner/tasks/:id/events — runner live log-ыг batch-аар илгээнэ (heartbeat давхар)
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authenticateRunner(req);
  if (!auth) return unauthorized();
  const { id } = await params;

  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: body.error.flatten() }, { status: 400 });

  const { data: task } = await auth.admin
    .from("tasks")
    .select("id, project_id, assignee_id, status")
    .eq("id", id)
    .single();
  if (!task) return Response.json({ error: "Task not found" }, { status: 404 });
  if (task.assignee_id !== auth.userId) return Response.json({ error: "Энэ task чинийх биш" }, { status: 403 });
  // CEO task-ыг цуцалсан бол runner-т мэдэгдэнэ → Claude-ийг зогсооно
  if (task.status !== "claimed") return Response.json({ ok: false, cancelled: true });

  if (body.data.events.length) {
    const rows = body.data.events.map((e) => ({
      task_id: id,
      project_id: task.project_id,
      kind: e.kind,
      content: e.content.slice(0, 2000),
    }));
    const { error } = await auth.admin.from("task_events").insert(rows);
    if (error) return Response.json({ error: error.message }, { status: 500 });
  }
  return Response.json({ ok: true });
}
