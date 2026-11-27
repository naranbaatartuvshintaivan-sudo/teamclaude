-- TeamClaude — нэг Supabase DB дээр баг, project, task, report, memory бүгд
-- Supabase SQL Editor дээр бүхэлд нь paste хийгээд Run.

create extension if not exists pgcrypto;

-- ───────────────────────── PROFILES ─────────────────────────
create table public.profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  nickname      text unique not null check (nickname ~ '^[a-z0-9_]{2,24}$'),
  display_name  text,
  avatar_url    text,
  bio           text,
  github_username text,
  ai_tools      text[] not null default '{}',     -- {"Claude Max","Claude Code","Cursor","ChatGPT"}
  can_run_claude_code boolean not null default false, -- CEO/worker runner ажиллуулж чадах эсэх
  last_seen_at  timestamptz,                      -- runner heartbeat
  created_at    timestamptz not null default now()
);

-- ───────────────────────── API KEYS ─────────────────────────
-- Түлхүүрийг хэзээ ч plain хадгалахгүй: sha256 hash + харуулах prefix л үлдэнэ.
create table public.api_keys (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles(id) on delete cascade,
  name         text not null default 'runner',
  prefix       text not null,                 -- "tc_live_ab12cd" (UI-д харуулах)
  key_hash     text not null unique,          -- encode(sha256(key),'hex')
  last_used_at timestamptz,
  revoked_at   timestamptz,
  created_at   timestamptz not null default now()
);
create index on public.api_keys (user_id);

-- ───────────────────────── PROJECTS ─────────────────────────
create table public.projects (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  description  text,
  instructions text not null default '',
  repo_url     text,                          -- https://github.com/org/repo
  base_branch  text not null default 'main',
  owner_id     uuid not null references public.profiles(id),
  ceo_id       uuid not null references public.profiles(id),
  round        int  not null default 0,
  status       text not null default 'active' check (status in ('active','paused','completed')),
  invite_code  text not null unique default substr(encode(gen_random_bytes(6),'hex'),1,8),
  created_at   timestamptz not null default now()
);

create table public.project_members (
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  role       text not null default 'worker' check (role in ('ceo','worker')),
  specialty  text,                             -- "frontend", "backend", "design", "Roblox Lua"...
  active     boolean not null default true,    -- энэ round-д ажиллах эсэх (уян хатан баг)
  joined_at  timestamptz not null default now(),
  primary key (project_id, user_id)
);

-- ───────────────────────── MEMORY ─────────────────────────
create table public.memories (
  id         uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  author_id  uuid references public.profiles(id) on delete set null,
  kind       text not null default 'note' check (kind in ('fact','decision','note','goal')),
  content    text not null,
  source     text not null default 'human' check (source in ('human','ceo','worker')),
  created_at timestamptz not null default now()
);
create index on public.memories (project_id, created_at desc);

-- ───────────────────────── TASKS ─────────────────────────
-- kind = 'plan'  → CEO-ийн Claude: бүх context уншаад дараагийн round-ын task-уудыг гаргана
-- kind = 'work'  → worker-ийн Claude: код бичээд push хийгээд report буцаана
create table public.tasks (
  id           uuid primary key default gen_random_uuid(),
  project_id   uuid not null references public.projects(id) on delete cascade,
  round        int  not null,
  kind         text not null default 'work' check (kind in ('plan','work')),
  title        text not null,
  prompt       text not null,                 -- CEO-ийн бичсэн даалгавар (server context нэмнэ)
  assignee_id  uuid not null references public.profiles(id),
  branch       text,
  status       text not null default 'queued'
               check (status in ('queued','claimed','done','failed','cancelled')),
  claimed_at   timestamptz,
  completed_at timestamptz,
  created_by   uuid references public.profiles(id),
  created_at   timestamptz not null default now()
);
create index on public.tasks (assignee_id, status);
create index on public.tasks (project_id, round);

-- ───────────────────────── REPORTS ─────────────────────────
create table public.reports (
  id          uuid primary key default gen_random_uuid(),
  task_id     uuid not null references public.tasks(id) on delete cascade,
  project_id  uuid not null references public.projects(id) on delete cascade,
  author_id   uuid not null references public.profiles(id),
  status      text not null check (status in ('done','partial','failed')),
  summary     text not null,
  done        text[] not null default '{}',
  not_done    text[] not null default '{}',
  blockers    text[] not null default '{}',
  help_needed text,
  links       text[] not null default '{}',   -- PR / commit / deploy URL
  raw_output  text,
  cost_usd    numeric(10,4),
  via         text not null default 'runner' check (via in ('runner','manual')),
  created_at  timestamptz not null default now()
);
create index on public.reports (project_id, created_at desc);

-- ───────────────────────── HELPERS ─────────────────────────
create or replace function public.is_member(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from project_members where project_id = p and user_id = auth.uid());
$$;

create or replace function public.is_ceo(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from projects where id = p and (ceo_id = auth.uid() or owner_id = auth.uid()));
$$;

-- Project үүсгэхэд owner автоматаар CEO гишүүн болно
create or replace function public.on_project_created() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into project_members(project_id, user_id, role)
  values (new.id, new.ceo_id, 'ceo') on conflict do nothing;
  if new.owner_id <> new.ceo_id then
    insert into project_members(project_id, user_id, role)
    values (new.id, new.owner_id, 'worker') on conflict do nothing;
  end if;
  return new;
end $$;
create trigger trg_project_created after insert on public.projects
for each row execute function public.on_project_created();

-- Invite code-оор нэгдэх
create or replace function public.join_project(code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare pid uuid;
begin
  select id into pid from projects where invite_code = code;
  if pid is null then raise exception 'Invite code буруу байна'; end if;
  insert into project_members(project_id, user_id, role)
  values (pid, auth.uid(), 'worker') on conflict do nothing;
  return pid;
end $$;

-- CEO солих (owner л хийнэ)
create or replace function public.set_ceo(p uuid, new_ceo uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists(select 1 from projects where id = p and owner_id = auth.uid()) then
    raise exception 'Зөвхөн owner CEO сольж чадна';
  end if;
  if not exists(select 1 from project_members where project_id = p and user_id = new_ceo) then
    raise exception 'Гишүүн биш хүнийг CEO болгох боломжгүй';
  end if;
  update project_members set role = 'worker' where project_id = p and role = 'ceo';
  update project_members set role = 'ceo' where project_id = p and user_id = new_ceo;
  update projects set ceo_id = new_ceo where id = p;
end $$;

-- Runner дараагийн task-аа атомаар авна (2 runner нэг task авахгүй).
-- 2 цагаас удаан claimed байгаа task-ыг дахин өгнө (runner унасан тохиолдол).
create or replace function public.claim_next_task(p_user uuid) returns setof public.tasks
language plpgsql security definer set search_path = public as $$
declare t tasks;
begin
  select * into t from tasks
  where assignee_id = p_user
    and (status = 'queued' or (status = 'claimed' and claimed_at < now() - interval '2 hours'))
    and exists(select 1 from projects pr where pr.id = tasks.project_id and pr.status = 'active')
  order by (kind = 'plan') desc, created_at
  limit 1
  for update skip locked;
  if not found then return; end if;
  update tasks set status = 'claimed', claimed_at = now() where id = t.id returning * into t;
  update profiles set last_seen_at = now() where id = p_user;
  return next t;
end $$;
revoke all on function public.claim_next_task(uuid) from public, anon, authenticated;

-- Round-ын бүх work task дуусахад CEO-д автоматаар 'plan' task үүсгэнэ → loop үргэлжилнэ
create or replace function public.maybe_schedule_planning(p uuid) returns void
language plpgsql security definer set search_path = public as $$
declare pr projects;
begin
  select * into pr from projects where id = p for update;
  if pr.status <> 'active' then return; end if;
  if exists(select 1 from tasks where project_id = p and status in ('queued','claimed')) then return; end if;
  insert into tasks(project_id, round, kind, title, prompt, assignee_id, created_by)
  values (p, pr.round, 'plan',
          case when pr.round = 0 then 'Kickoff: зорилгыг задлаад баг руу хуваарилах'
               else 'Round ' || pr.round || ' review → дараагийн төлөвлөгөө' end,
          'Өмнөх round-ын report-уудыг уншаад дараагийн хуваарилалтыг гарга.', pr.ceo_id, pr.ceo_id);
end $$;
revoke all on function public.maybe_schedule_planning(uuid) from public, anon, authenticated;

-- ───────────────────────── RLS ─────────────────────────
alter table public.profiles        enable row level security;
alter table public.api_keys        enable row level security;
alter table public.projects        enable row level security;
alter table public.project_members enable row level security;
alter table public.memories        enable row level security;
alter table public.tasks           enable row level security;
alter table public.reports         enable row level security;

-- profiles: нэвтэрсэн хүн бүгдийг харна, өөрийнхөө л засна
create policy "profiles read"   on public.profiles for select to authenticated using (true);
create policy "profiles insert" on public.profiles for insert to authenticated with check (id = auth.uid());
create policy "profiles update" on public.profiles for update to authenticated using (id = auth.uid());

-- api_keys: зөвхөн өөрийнх. Insert-ийг server (service role) хийнэ.
create policy "keys read"   on public.api_keys for select to authenticated using (user_id = auth.uid());
create policy "keys revoke" on public.api_keys for update to authenticated using (user_id = auth.uid());

-- projects
create policy "projects read"   on public.projects for select to authenticated using (public.is_member(id) or owner_id = auth.uid());
create policy "projects insert" on public.projects for insert to authenticated
  with check (owner_id = auth.uid() and ceo_id = auth.uid());
create policy "projects update" on public.projects for update to authenticated using (public.is_ceo(id));
create policy "projects delete" on public.projects for delete to authenticated using (owner_id = auth.uid());

-- members
create policy "members read"   on public.project_members for select to authenticated using (public.is_member(project_id));
create policy "members update" on public.project_members for update to authenticated
  using (public.is_ceo(project_id) or user_id = auth.uid());
create policy "members delete" on public.project_members for delete to authenticated
  using (public.is_ceo(project_id) or user_id = auth.uid());

-- memories: гишүүд уншина/нэмнэ, author эсвэл CEO устгана
create policy "memories read"   on public.memories for select to authenticated using (public.is_member(project_id));
create policy "memories insert" on public.memories for insert to authenticated
  with check (public.is_member(project_id) and author_id = auth.uid());
create policy "memories delete" on public.memories for delete to authenticated
  using (author_id = auth.uid() or public.is_ceo(project_id));

-- tasks: гишүүд уншина, CEO гараар нэмж/засна (runner service role-оор бичнэ)
create policy "tasks read"   on public.tasks for select to authenticated using (public.is_member(project_id));
create policy "tasks insert" on public.tasks for insert to authenticated with check (public.is_ceo(project_id));
create policy "tasks update" on public.tasks for update to authenticated using (public.is_ceo(project_id));

-- reports: гишүүд уншина. Бичихийг server route (API key / session шалгасны дараа) хийнэ.
create policy "reports read" on public.reports for select to authenticated using (public.is_member(project_id));

-- ───────────────────────── REALTIME ─────────────────────────
alter publication supabase_realtime add table public.tasks, public.reports, public.memories, public.project_members;
