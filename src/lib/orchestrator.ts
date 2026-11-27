import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Memory, Member, Profile, Project, Report, Task } from "./types";
import type { PlanInput, ReportInput } from "./schemas";
import { isOnline } from "./types";

type Admin = SupabaseClient;

// ─────────────────────────── CONTEXT ───────────────────────────

async function loadContext(admin: Admin, projectId: string) {
  const [{ data: project }, { data: members }, { data: memories }] = await Promise.all([
    admin.from("projects").select("*").eq("id", projectId).single(),
    admin.from("project_members").select("*, profile:profiles(*)").eq("project_id", projectId),
    admin
      .from("memories")
      .select("*")
      .eq("project_id", projectId)
      .order("created_at", { ascending: true })
      .limit(200),
  ]);
  return {
    project: project as Project,
    members: (members ?? []) as (Member & { profile: Profile })[],
    memories: (memories ?? []) as Memory[],
  };
}

const bullets = (xs: string[]) => (xs.length ? xs.map((x) => `- ${x}`).join("\n") : "- (байхгүй)");

function memoryBlock(memories: Memory[]) {
  if (!memories.length) return "(хоосон)";
  return memories
    .map((m) => `- [${m.kind}${m.source !== "human" ? `/${m.source}` : ""}] ${m.content}`)
    .join("\n");
}

// ─────────────────────────── PROMPTS ───────────────────────────

/** Worker-ийн Claude Code-д очих бүрэн prompt */
export async function buildWorkPrompt(admin: Admin, task: Task) {
  const { project, members, memories } = await loadContext(admin, task.project_id);
  const me = members.find((m) => m.user_id === task.assignee_id);
  const ceo = members.find((m) => m.user_id === project.ceo_id);
  const branch = task.branch || `tc/r${task.round}-${me?.profile.nickname ?? "worker"}`;

  return `# TeamClaude · ${project.name} · Round ${task.round}

Чи бол олон Claude Code agent-тай багийн WORKER. CEO agent (@${ceo?.profile.nickname}) чамд доорх даалгаврыг хуваарилсан.
Чиний ажилтан: @${me?.profile.nickname}${me?.specialty ? ` (${me.specialty})` : ""}.

## Project instructions
${project.instructions || "(байхгүй)"}

## Shared memory (багийн бүх agent-ийн мэдлэг)
${memoryBlock(memories)}

## ЧИНИЙ ДААЛГАВАР: ${task.title}
${task.prompt}

## Git дүрэм
${
  project.repo_url
    ? `- Repo: ${project.repo_url} (одоогийн working directory)
- Base branch: \`${project.base_branch}\`. Чиний branch: \`${branch}\` (runner аль хэдийн checkout хийсэн)
- Жижиг, утгатай commit хий. Дуусаад: \`git push -u origin ${branch}\`
- \`${project.base_branch}\` руу ШУУД push хийхийг хориглоно. \`gh\` байвал PR нээж, link-ийг report-д оруул.
- Бусад worker-уудтай давхцахгүйн тулд зөвхөн даалгаварт хамаарах файлуудыг өөрчил.`
    : "- Repo тохируулаагүй. Ажлаа одоогийн directory-д хийгээд гол үр дүнг report-д бич."
}

## REPORT (заавал)
Ажлаа дуусгаад (эсвэл гацвал) хамгийн төгсгөлд яг ганц ийм блок гарга. CEO agent үүнийг уншаад дараагийн round-ыг төлөвлөнө:

<report>
{"status":"done|partial|failed","summary":"1-3 өгүүлбэр","done":["хийсэн зүйл"],"not_done":["дутуу үлдсэн"],"blockers":["гацсан шалтгаан / алдаа"],"help_needed":"хэнээс юу хэрэгтэй (жишээ нь: backend agent-аас API endpoint)","links":["PR/commit URL"]}
</report>`;
}

/** CEO-ийн Claude Code-д очих planning prompt */
export async function buildPlanPrompt(admin: Admin, task: Task) {
  const { project, members, memories } = await loadContext(admin, task.project_id);

  const fromRound = Math.max(1, project.round - 1);
  const [{ data: tasks }, { data: reports }] = await Promise.all([
    admin.from("tasks").select("*").eq("project_id", project.id).eq("kind", "work").gte("round", fromRound),
    admin
      .from("reports")
      .select("*")
      .eq("project_id", project.id)
      .order("created_at", { ascending: false })
      .limit(30),
  ]);

  const nick = (id: string) => members.find((m) => m.user_id === id)?.profile.nickname ?? "?";
  const team = members
    .map((m) => {
      const p = m.profile;
      return `- @${p.nickname} — role: ${m.role}${m.specialty ? `, specialty: ${m.specialty}` : ""}, tools: ${
        p.ai_tools.join(", ") || "?"
      }, runner: ${isOnline(p) ? "ONLINE" : "offline"}, ${m.active ? "энэ round-д боломжтой" : "ИДЭВХГҮЙ (task бүү өг)"}`;
    })
    .join("\n");

  const history =
    (tasks as Task[] | null)?.length
      ? (tasks as Task[])
          .map((t) => {
            const r = (reports as Report[] | null)?.find((x) => x.task_id === t.id);
            return `### R${t.round} · @${nick(t.assignee_id)} · ${t.title} [${t.status}]
${
  r
    ? `summary: ${r.summary}
done:\n${bullets(r.done)}
not_done:\n${bullets(r.not_done)}
blockers:\n${bullets(r.blockers)}
help_needed: ${r.help_needed ?? "-"}
links: ${r.links.join(" ") || "-"}`
    : "(report ирээгүй)"
}`;
          })
          .join("\n\n")
      : "(Одоогоор ажил хийгдээгүй — энэ бол kickoff.)";

  return `# TeamClaude · ${project.name} · CEO planning (Round ${project.round} → ${project.round + 1})

Чи бол энэ багийн CEO / тархи agent. Баг бүрийн гишүүн өөрийн Claude Code-оо өөрийн компьютер дээр ажиллуулж байгаа.
Чиний ажил: бүх context-ыг уншаад, дараагийн round-ын даалгавруудыг хуваарилах.

## Project instructions
${project.instructions || "(байхгүй)"}
${project.repo_url ? `\nRepo: ${project.repo_url} (base: ${project.base_branch}). Working directory нь энэ repo — шаардлагатай бол уншиж болно, гэхдээ код БҮҮ бич.` : ""}

## Shared memory (goal = хүний өгсөн зорилго/чиглэл)
${memoryBlock(memories)}

## Баг
${team}

## Сүүлийн round-уудын task + report
${history}

## Хуваарилалтын дүрэм
- Багийн хэмжээ уян хатан: ажил бага бол 1-2 хүн л ажиллуул. Хүн бүрт заавал task өгөх шаардлагагүй.
- ИДЭВХГҮЙ гишүүнд task бүү өг. Runner ONLINE хүнийг илүүд үз.
- Task бүр бие даасан, тодорхой байх: аль файл/folder, ямар үр дүн, хэрхэн шалгах. Хоорондоо файл давхцуулахгүй.
- Өмнөх report-ын blockers/help_needed-д заавал хариу өг (дахин хуваарилах, өөр хүнээр туслуулах).
- Branch нэр: feat/..., fix/... гэх мэт, task бүрт өөр.
- Бүх ажил дууссан бол project_complete=true, tasks=[].
- memory: багийн бүх agent мэдэх ёстой шинэ шийдвэр/баримт (богино).

## OUTPUT (заавал, хамгийн төгсгөлд яг ганц блок)
<plan>
{"summary":"Энэ round-д юу хийх, яагаад (CEO-ийн мессеж багт)","memory":["..."],"project_complete":false,"tasks":[{"assignee":"nickname","title":"...","branch":"feat/...","prompt":"Дэлгэрэнгүй заавар..."}]}
</plan>`;
}

export async function buildPrompt(admin: Admin, task: Task) {
  return task.kind === "plan" ? buildPlanPrompt(admin, task) : buildWorkPrompt(admin, task);
}

// ─────────────────────────── INGEST ───────────────────────────

export async function submitReport(
  admin: Admin,
  task: Task,
  authorId: string,
  input: ReportInput,
  opts: { via: "runner" | "manual"; raw?: string; costUsd?: number | null },
) {
  const { error } = await admin.from("reports").insert({
    task_id: task.id,
    project_id: task.project_id,
    author_id: authorId,
    status: input.status,
    summary: input.summary,
    done: input.done,
    not_done: input.not_done,
    blockers: input.blockers,
    help_needed: input.help_needed ?? null,
    links: input.links,
    raw_output: opts.raw?.slice(-20000) ?? null,
    cost_usd: opts.costUsd ?? null,
    via: opts.via,
  });
  if (error) throw new Error(error.message);

  await admin
    .from("tasks")
    .update({ status: input.status === "failed" ? "failed" : "done", completed_at: new Date().toISOString() })
    .eq("id", task.id);

  // Round дууссан бол CEO-д planning task автоматаар
  await admin.rpc("maybe_schedule_planning", { p: task.project_id });
}

export async function submitPlan(
  admin: Admin,
  task: Task,
  authorId: string,
  plan: PlanInput,
  opts: { via: "runner" | "manual"; raw?: string; costUsd?: number | null },
) {
  const { project, members } = await loadContext(admin, task.project_id);
  const nextRound = project.round + 1;
  const byNick = new Map(members.map((m) => [m.profile.nickname.toLowerCase(), m]));

  const rows = plan.tasks.map((t) => {
    const m = byNick.get(t.assignee.replace(/^@/, "").toLowerCase());
    return {
      project_id: project.id,
      round: nextRound,
      kind: "work" as const,
      title: t.title,
      prompt: m ? t.prompt : `(CEO "${t.assignee}" гэсэн гишүүн олдсонгүй → CEO-д шилжив)\n\n${t.prompt}`,
      assignee_id: m?.user_id ?? project.ceo_id,
      branch: t.branch ?? null,
      created_by: authorId,
    };
  });

  if (rows.length) {
    const { error } = await admin.from("tasks").insert(rows);
    if (error) throw new Error(error.message);
  }
  if (plan.memory.length) {
    await admin.from("memories").insert(
      plan.memory.map((content) => ({
        project_id: project.id,
        author_id: authorId,
        kind: "decision",
        content,
        source: "ceo",
      })),
    );
  }

  await admin
    .from("projects")
    .update({ round: nextRound, ...(plan.project_complete ? { status: "completed" } : {}) })
    .eq("id", project.id);

  // CEO-ийн plan-ыг feed дээр мессеж байдлаар харуулахын тулд report болгож хадгална
  await admin.from("reports").insert({
    task_id: task.id,
    project_id: project.id,
    author_id: authorId,
    status: "done",
    summary: plan.summary,
    done: rows.map((r) => r.title),
    raw_output: opts.raw?.slice(-20000) ?? null,
    cost_usd: opts.costUsd ?? null,
    via: opts.via,
  });
  await admin
    .from("tasks")
    .update({ status: "done", completed_at: new Date().toISOString() })
    .eq("id", task.id);

  return { created: rows.length, round: nextRound };
}
