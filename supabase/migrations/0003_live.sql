-- TeamClaude v2: live log, өөрчлөгдсөн файлууд, permission denial-ууд
-- Supabase SQL Editor дээр бүхэлд нь paste хийгээд Run. Дахин ажиллуулахад аюулгүй (idempotent).

-- ───────── Live log: runner Claude Code-ийн алхам бүрийг (tool, текст, алдаа) энд бичнэ ─────────
create table if not exists public.task_events (
  id         bigint generated always as identity primary key,
  task_id    uuid not null references public.tasks(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  kind       text not null check (kind in ('status','text','tool','error','result')),
  content    text not null,
  created_at timestamptz not null default now()
);
create index if not exists task_events_task_idx on public.task_events (task_id, id);

alter table public.task_events enable row level security;
drop policy if exists "events read" on public.task_events;
create policy "events read" on public.task_events for select to authenticated using (public.is_member(project_id));

grant select on public.task_events to authenticated;
grant all on public.task_events to service_role;
grant usage, select on all sequences in schema public to service_role;

-- ───────── Report-д юу өөрчлөгдсөнийг хадгална ─────────
alter table public.reports add column if not exists changes text;            -- git diff --stat + patch (таслагдсан)
alter table public.reports add column if not exists denied_tools text[] not null default '{}'; -- зөвшөөрөл аваагүй tool-ууд

-- ───────── Realtime ─────────
do $$ begin
  alter publication supabase_realtime add table public.task_events;
exception when duplicate_object then null; end $$;
