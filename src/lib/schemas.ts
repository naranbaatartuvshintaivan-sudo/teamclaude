import { z } from "zod";

const strList = z.array(z.string()).default([]);

export const ReportSchema = z.object({
  status: z.enum(["done", "partial", "failed"]),
  summary: z.string().min(1).max(4000),
  done: strList,
  not_done: strList,
  blockers: strList,
  help_needed: z.string().nullish(),
  links: strList,
});
export type ReportInput = z.infer<typeof ReportSchema>;

export const PlanSchema = z.object({
  summary: z.string().min(1).max(4000),
  memory: strList,
  project_complete: z.boolean().default(false),
  tasks: z
    .array(
      z.object({
        assignee: z.string().min(1), // nickname
        title: z.string().min(1).max(200),
        branch: z.string().max(120).nullish(),
        prompt: z.string().min(1).max(20000),
      }),
    )
    .max(20)
    .default([]),
});
export type PlanInput = z.infer<typeof PlanSchema>;

/** Claude-ийн гаралтаас <report>{...}</report> эсвэл <plan>{...}</plan> блокыг гаргаж авна */
export function extractBlock(text: string, tag: "report" | "plan"): unknown | null {
  const re = new RegExp(`<${tag}>\\s*([\\s\\S]*?)\\s*</${tag}>`, "gi");
  const matches = [...text.matchAll(re)];
  const last = matches.at(-1)?.[1];
  if (!last) return null;
  const cleaned = last.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "");
  try {
    return JSON.parse(cleaned);
  } catch {
    return null;
  }
}
