import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Avatar } from "@/components/Avatar";
import { CeoMessage } from "@/components/CeoMessage";
import { Composer } from "@/components/Composer";
import { ProjectPanel } from "@/components/ProjectPanel";
import { RealtimeRefresh } from "@/components/RealtimeRefresh";
import { TaskCard } from "@/components/TaskCard";
import { SetupCommands } from "@/components/SetupCommands";
import type { Member, Memory, Profile, Project, Report, Task } from "@/lib/types";

type Item =
  | { type: "goal"; at: string; memory: Memory }
  | { type: "task"; at: string; task: Task };

export default async function ProjectPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ joined?: string }> }) {
  const { id } = await params;
  const { joined } = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const [{ data: project }, { data: members }, { data: memories }, { data: tasks }, { data: reports }] = await Promise.all([
    supabase.from("projects").select("*").eq("id", id).maybeSingle<Project>(),
    supabase.from("project_members").select("*, profile:profiles(*)").eq("project_id", id),
    supabase.from("memories").select("*").eq("project_id", id).order("created_at"),
    supabase.from("tasks").select("*").eq("project_id", id).order("created_at"),
    supabase.from("reports").select("*").eq("project_id", id),
  ]);
  if (!project) notFound();

  const team = (members ?? []) as (Member & { profile: Profile })[];
  const profileOf = (uid: string) => team.find((m) => m.user_id === uid)?.profile;
  const reportOf = (tid: string) => (reports as Report[]).find((r) => r.task_id === tid);
  const isCeo = project.ceo_id === user!.id || project.owner_id === user!.id;

  const timeline: Item[] = [
    ...((memories ?? []) as Memory[]).filter((m) => m.kind === "goal").map((m) => ({ type: "goal" as const, at: m.created_at, memory: m })),
    ...((tasks ?? []) as Task[]).map((t) => ({ type: "task" as const, at: t.created_at, task: t })),
  ].sort((a, b) => a.at.localeCompare(b.at));

  const open = (tasks as Task[]).filter((t) => t.status === "queued" || t.status === "claimed");
  const busy = open.some((t) => t.kind === "work");

  return (
    <div className="flex h-full">
      <RealtimeRefresh projectId={id} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b border-border px-6 py-3">
          <h1 className="truncate font-serif text-xl">{project.name}</h1>
          <span className="rounded-full bg-hover px-2 py-0.5 text-xs text-muted">
            {project.status === "completed" ? "✅ completed" : project.status === "paused" ? "⏸ paused" : `Round ${project.round}`}
          </span>
          <div className="ml-auto flex -space-x-2">
            {team.map((m) => <Avatar key={m.user_id} profile={m.profile} size={26} showStatus />)}
          </div>
        </header>

        <div className="flex-1 overflow-y-auto">
          <div className="mx-auto max-w-3xl space-y-5 px-6 py-8">
            {joined && (
              <div className="rounded-2xl border border-accent/40 bg-accent/5 p-4">
                <h3 className="font-medium">🎉 Багт нэгдлээ! Одоо компьютерээ холбо</h3>
                <p className="mt-1 mb-3 text-sm text-muted">
                  Claude Code-той бол доорх 4 мөрийг терминал дээр ажиллуул — CEO task оноомогц чиний компьютер дээр автоматаар эхэлнэ.
                  Claude Code-гүй бол task card дээрх <b>Prompt хуулах</b>-аар manual оролцоно.
                </p>
                <SetupCommands appUrl={process.env.NEXT_PUBLIC_APP_URL ?? ""} />
              </div>
            )}
            {timeline.length === 0 && (
              <div className="py-16 text-center">
                <h2 className="font-serif text-3xl">Юу бүтээх вэ?</h2>
                <p className="mt-2 text-sm text-muted">
                  Доор зорилгоо бич. CEO (@{profileOf(project.ceo_id)?.nickname})-ийн Claude бүх context-ыг уншаад багт хуваарилна.
                </p>
              </div>
            )}
            {timeline.map((item) =>
              item.type === "goal" ? (
                <div key={item.memory.id} className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl bg-hover px-4 py-2.5 text-[15px]">
                    <div className="mb-0.5 text-[11px] text-muted">@{profileOf(item.memory.author_id ?? "")?.nickname}</div>
                    <p className="whitespace-pre-wrap">{item.memory.content}</p>
                  </div>
                </div>
              ) : item.task.kind === "plan" ? (
                <CeoMessage key={item.task.id} task={item.task} report={reportOf(item.task.id)} ceo={profileOf(item.task.assignee_id)} isMine={item.task.assignee_id === user!.id} />
              ) : (
                <TaskCard key={item.task.id} task={item.task} report={reportOf(item.task.id)} assignee={profileOf(item.task.assignee_id)} isMine={item.task.assignee_id === user!.id} isCeo={isCeo} />
              ),
            )}
          </div>
        </div>

        <div className="mx-auto w-full max-w-3xl px-6 pb-6">
          <Composer projectId={id} busy={busy} />
        </div>
      </div>
      <ProjectPanel project={project} members={team} memories={(memories ?? []) as Memory[]} me={user!.id} />
    </div>
  );
}
