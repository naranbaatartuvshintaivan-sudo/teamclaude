import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Task } from "./types";
import { PlanSchema, ReportSchema, extractBlock } from "./schemas";
import { submitPlan, submitReport } from "./orchestrator";

/** Claude-ийн бүтэн гаралт → report/plan. Parse амжилтгүй бол failed report үүсгэж loop гацахгүй. */
export async function ingestOutput(
  admin: SupabaseClient,
  task: Task,
  authorId: string,
  output: string,
  opts: { via: "runner" | "manual"; costUsd?: number | null; isError?: boolean },
) {
  if (task.kind === "plan") {
    const parsed = PlanSchema.safeParse(extractBlock(output, "plan"));
    if (parsed.success) {
      const r = await submitPlan(admin, task, authorId, parsed.data, { ...opts, raw: output });
      return { ok: true as const, kind: "plan" as const, ...r };
    }
    // Plan буруу бол failed болгож raw output-ыг хадгална (хязгааргүй retry loop-оос сэргийлнэ).
    // Composer дээр дахин мессеж бичихэд шинэ plan task үүснэ.
    await admin.from("reports").insert({
      task_id: task.id,
      project_id: task.project_id,
      author_id: authorId,
      status: "failed",
      summary: opts.isError ? "CEO-ийн Claude Code алдаатай дууслаа." : "CEO гаралтаас <plan> JSON олдсонгүй.",
      blockers: [output.slice(-1500)],
      raw_output: output.slice(-20000),
      cost_usd: opts.costUsd ?? null,
      via: opts.via,
    });
    await admin.from("tasks").update({ status: "failed", completed_at: new Date().toISOString() }).eq("id", task.id);
    return { ok: false as const, error: "CEO гаралтаас <plan> JSON олдсонгүй — task failed болж raw output хадгалагдлаа." };
  }

  const parsed = ReportSchema.safeParse(extractBlock(output, "report"));
  const report = parsed.success
    ? parsed.data
    : {
        status: "failed" as const,
        summary: opts.isError
          ? "Claude Code алдаатай дууслаа (report блок байхгүй)."
          : "Report блок олдсонгүй — raw output-ыг CEO шалгана.",
        done: [],
        not_done: [],
        blockers: [output.slice(-800)],
        help_needed: null,
        links: [],
      };
  await submitReport(admin, task, authorId, report, { ...opts, raw: output });
  return { ok: parsed.success, kind: "work" as const, status: report.status };
}
