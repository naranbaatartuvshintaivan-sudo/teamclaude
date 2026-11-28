"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { generateApiKey } from "@/lib/apikey";
import { buildPrompt } from "@/lib/orchestrator";
import { ingestOutput } from "@/lib/ingest";
import type { Task } from "@/lib/types";

async function requireUser() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return { supabase, user };
}

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

// ─────────── Profile ───────────
export async function saveProfile(_prev: unknown, form: FormData) {
  const { supabase, user } = await requireUser();
  const nickname = str(form, "nickname").toLowerCase().replace(/[^a-z0-9_]/g, "");
  if (nickname.length < 2) return { error: "Nickname дор хаяж 2 тэмдэгт (a-z, 0-9, _) байх ёстой" };
  const row = {
    id: user.id,
    nickname,
    display_name: str(form, "display_name") || null,
    bio: str(form, "bio") || null,
    github_username: str(form, "github_username") || null,
    ai_tools: form.getAll("ai_tools").map(String),
    can_run_claude_code: form.get("can_run_claude_code") === "on",
    avatar_url: (user.user_metadata?.avatar_url as string | undefined) ?? null,
  };
  const { error } = await supabase.from("profiles").upsert(row);
  if (error) {
    console.error("[saveProfile] алдаа:", error);
    return { error: error.code === "23505" ? "Энэ nickname аль хэдийн авагдсан" : error.message };
  }
  revalidatePath("/", "layout");
  // Invite линкээр орж ирсэн бол профайл үүсгэсний дараа шууд project-д нэгдүүлнэ
  const next = (await cookies()).get("tc_next")?.value;
  redirect(next && /^\/join\/[a-zA-Z0-9]+\/accept$/.test(next) ? next : "/projects");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

// ─────────── Projects ───────────
export async function createProject(_prev: unknown, form: FormData) {
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase
    .from("projects")
    .insert({
      name: str(form, "name"),
      description: str(form, "description") || null,
      instructions: str(form, "instructions"),
      repo_url: str(form, "repo_url") || null,
      base_branch: str(form, "base_branch") || "main",
      owner_id: user.id,
      ceo_id: user.id,
    })
    .select("id")
    .single();
  if (error) return { error: error.message };
  redirect(`/projects/${data.id}`);
}

export async function joinProject(_prev: unknown, form: FormData) {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("join_project", { code: str(form, "code") });
  if (error) return { error: error.message };
  redirect(`/projects/${data}`);
}

export async function updateProject(projectId: string, patch: { instructions?: string; repo_url?: string | null; status?: string; name?: string }) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("projects").update(patch).eq("id", projectId);
  if (error) return { error: error.message };
  revalidatePath(`/projects/${projectId}`);
}

export async function updateMember(projectId: string, userId: string, patch: { active?: boolean; specialty?: string | null }) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("project_members").update(patch).eq("project_id", projectId).eq("user_id", userId);
  if (error) return { error: error.message };
  revalidatePath(`/projects/${projectId}`);
}

export async function setCeo(projectId: string, userId: string) {
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("set_ceo", { p: projectId, new_ceo: userId });
  if (error) return { error: error.message };
  revalidatePath(`/projects/${projectId}`);
}

// ─────────── Memory ───────────
export async function addMemory(projectId: string, kind: string, content: string) {
  const { supabase, user } = await requireUser();
  if (!content.trim()) return;
  const { error } = await supabase
    .from("memories")
    .insert({ project_id: projectId, author_id: user.id, kind, content: content.trim(), source: "human" });
  if (error) return { error: error.message };
  revalidatePath(`/projects/${projectId}`);
}

export async function deleteMemory(projectId: string, id: string) {
  const { supabase } = await requireUser();
  await supabase.from("memories").delete().eq("id", id);
  revalidatePath(`/projects/${projectId}`);
}

/** Composer: зорилго/чиглэл бичнэ → memory(goal) + CEO-д planning task (нээлттэй ажил байхгүй бол) */
export async function postGoal(projectId: string, content: string) {
  const { supabase, user } = await requireUser();
  if (!content.trim()) return;
  const { error } = await supabase
    .from("memories")
    .insert({ project_id: projectId, author_id: user.id, kind: "goal", content: content.trim(), source: "human" });
  if (error) return { error: error.message }; // RLS: гишүүн биш бол энд унана

  const admin = createAdminClient();
  await admin.from("projects").update({ status: "active" }).eq("id", projectId).eq("status", "completed");
  await admin.rpc("maybe_schedule_planning", { p: projectId });
  revalidatePath(`/projects/${projectId}`);
}

// ─────────── Tasks (manual copy/paste mode) ───────────
async function myTask(taskId: string) {
  const { supabase, user } = await requireUser();
  const { data: task } = await supabase.from("tasks").select("*").eq("id", taskId).single<Task>();
  if (!task || task.assignee_id !== user.id) throw new Error("Энэ task чинийх биш");
  return { task, user };
}

export async function getTaskPrompt(taskId: string) {
  const { task } = await myTask(taskId);
  return buildPrompt(createAdminClient(), task);
}

/** Runner-гүй хүн: prompt-оо Claude руу copy → гаралтаа энд paste */
export async function submitManualOutput(taskId: string, output: string) {
  const { task, user } = await myTask(taskId);
  const admin = createAdminClient();
  if (task.status === "queued") await admin.from("tasks").update({ status: "claimed", claimed_at: new Date().toISOString() }).eq("id", task.id);
  const res = await ingestOutput(admin, { ...task, status: "claimed" }, user.id, output, { via: "manual" });
  revalidatePath(`/projects/${task.project_id}`);
  return res;
}

export async function cancelTask(projectId: string, taskId: string) {
  const { supabase } = await requireUser();
  await supabase.from("tasks").update({ status: "cancelled" }).eq("id", taskId);
  await createAdminClient().rpc("maybe_schedule_planning", { p: projectId });
  revalidatePath(`/projects/${projectId}`);
}

/** CEO: failed/partial/cancelled task-ыг ижил даалгавартайгаар дахин queue-д оруулна */
export async function retryTask(taskId: string) {
  const { supabase, user } = await requireUser();
  const { data: t } = await supabase.from("tasks").select("*").eq("id", taskId).single<Task>();
  if (!t) return { error: "Task олдсонгүй" };
  const { error } = await supabase.from("tasks").insert({
    project_id: t.project_id,
    round: t.round,
    kind: t.kind,
    title: t.title.startsWith("↻ ") ? t.title : `↻ ${t.title}`,
    prompt: t.prompt,
    assignee_id: t.assignee_id,
    branch: t.branch,
    created_by: user.id,
  });
  if (error) return { error: error.message };
  // Project completed байсан бол дахин active болгоно (эс бөгөөс runner авахгүй)
  await supabase.from("projects").update({ status: "active" }).eq("id", t.project_id).eq("status", "completed");
  revalidatePath(`/projects/${t.project_id}`);
}

// ─────────── API keys ───────────
export async function createApiKey(name: string) {
  const { user } = await requireUser();
  const { key, prefix, hash } = generateApiKey();
  const { error } = await createAdminClient()
    .from("api_keys")
    .insert({ user_id: user.id, name: name || "runner", prefix, key_hash: hash });
  if (error) return { error: error.message };
  revalidatePath("/settings");
  return { key }; // Зөвхөн нэг удаа харуулна
}

/** Device login: runner өөрөө key үүсгээд hash-ыг нь /connect-оор илгээсэн → энэ account-д бүртгэнэ */
export async function approveDevice(hash: string, prefix: string, name: string) {
  const { supabase, user } = await requireUser();
  if (!/^[0-9a-f]{64}$/.test(hash) || !/^tc_live_[A-Za-z0-9]{6}$/.test(prefix)) return { error: "Линк буруу" };
  const { data: profile } = await supabase.from("profiles").select("id").eq("id", user.id).maybeSingle();
  if (!profile) return { error: "Эхлээд профайлаа үүсгэ" };
  const { error } = await createAdminClient()
    .from("api_keys")
    .insert({ user_id: user.id, name: (name || "runner").slice(0, 40), prefix, key_hash: hash });
  if (error) return { error: error.code === "23505" ? "Энэ компьютер аль хэдийн холбогдсон" : error.message };
  revalidatePath("/settings");
}

export async function revokeApiKey(id: string) {
  const { supabase } = await requireUser();
  await supabase.from("api_keys").update({ revoked_at: new Date().toISOString() }).eq("id", id);
  revalidatePath("/settings");
}
