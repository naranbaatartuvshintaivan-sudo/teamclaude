# TeamClaude 🧠→🤖🤖🤖

Найзуудынхаа Claude Code-уудыг нэг баг болгох систем. Нэг хүний Claude нь **CEO / тархи** болж ажлыг задлан хуваарилна, бусдынх нь **worker** болж өөрсдийн компьютер дээр автоматаар task аваад гүйцэтгэнэ, дуусаад report буцаана. CEO бүх report-ыг уншаад дараагийн round-ыг төлөвлөнө. Loop.

Хүн бүр **өөрийн** Claude account-ыг ашиглана. App ямар ч Claude token хадгалахгүй, хуваалцахгүй.

```
 [Web app — Next.js + Supabase]                         [Найз бүрийн компьютер]
 ┌─────────────────────────────┐   API key (Bearer)   ┌──────────────────────────┐
 │ Project: name, instructions │ ◀──── claim ──────── │ teamclaude run (runner)  │
 │ Memory (нэг DB)             │                      │   ├ git clone / branch   │
 │ Tasks  (round бүрээр)       │ ───── prompt ──────▶ │   ├ claude -p  (өөрийн   │
 │ Reports                     │                      │   │   subscription)      │
 │                             │ ◀──── result ─────── │   └ <report>{json}       │
 └─────────────────────────────┘                      └──────────────────────────┘
   Round дуусмагц → CEO-д автоматаар "plan" task → CEO-ийн runner <plan>{tasks} буцаана
```

## Loop яг яаж явдаг вэ

1. Хүн composer дээр зорилго бичнэ ("Mongol chatbot MVP хийе") → memory-д `goal` болж хадгалагдана → CEO-д **plan task** автоматаар үүснэ.
2. CEO-ийн runner plan task-ыг авна → server бүх context-ыг (instructions, memory, баг: nickname/specialty/AI tools/online эсэх, өмнөх report-ууд) нэг prompt болгоно → `claude -p` → `<plan>{"tasks":[{"assignee":"bat",...}]}</plan>`.
3. Server plan-ыг задлаад task-уудыг гишүүдэд онооно (nickname-аар). Идэвхгүй (`active=false`) гишүүнд task өгөхгүй — баг уян хатан.
4. Worker бүрийн runner өөрт ирсэн task-ыг авна → repo clone → өөрийн branch → `claude -p` → код бичээд push → `<report>{done, not_done, blockers, help_needed, links}</report>`.
5. Round-ын бүх task дуусмагц (DB function `maybe_schedule_planning`) CEO-д дахин plan task үүснэ → 2-р алхам руу. CEO `project_complete: true` гэвэл зогсоно.

Runner ажиллуулаагүй хүн **manual mode** ашиглаж болно: task card дээр "Prompt хуулах" → claude.ai / Claude Code руу paste → гаралтыг "Гаралт paste хийх" рүү буцааж хийнэ.

## Setup (≈15 мин)

### 1. Supabase
1. [supabase.com](https://supabase.com) дээр project үүсгэ (багаас нэг хүн).
2. SQL Editor → `supabase/migrations/0001_init.sql`-ийг бүхэлд нь paste → Run.
3. Authentication → Providers → Google асаа (эсвэл зөвхөн email magic link).
4. Authentication → URL Configuration → Redirect URL: `http://localhost:3000/auth/callback`, `https://<your-app>.vercel.app/auth/callback`.

### 2. Web app
```bash
cp .env.example .env.local   # Supabase URL, anon key, service_role key-ээ бөглө
npm i
npm run dev
```
Vercel дээр deploy хийхдээ дээрх 4 env-ийг тавь. `SUPABASE_SERVICE_ROLE_KEY` зөвхөн server талд ашиглагдана.

### 3. Найз бүр (worker / CEO)
```bash
# Claude Code — өөрийн account-оор нэвтэр
npm i -g @anthropic-ai/claude-code
claude

# Runner
cd runner && npm i && npm run build && npm link

# Web app → "Runner & API keys" → Generate → гарсан key-ээр:
teamclaude login --url https://<your-app>.vercel.app --key tc_live_...
teamclaude run
```
- `--interval 15` — хэдэн секунд тутам шалгах
- `--once` — нэг task хийгээд зогсох
- `--yolo` — `--dangerously-skip-permissions` (зөвхөн итгэлтэй repo дээр)
- Default permission: файл засах + `git/gh/npm/pnpm/npx/node` командуудыг асуулгүй. `~/.teamclaude/config.json` дээр `claudeArgs`-аар өөрчилж болно.

GitHub: project-ийн repo дээр бүх гишүүнийг collaborator болго. Push нь хүн бүрийн өөрийн git credential-аар явна.

## Шинэ (v0.2)
- Live log: runner `claude -p --output-format stream-json`-ийн алхам бүрийг `task_events` руу илгээж, project хуудсан дээр realtime харагдана.
- Long-poll claim (25с) → task ирмэгц ≈2с дотор эхэлнэ.
- Report-д `git diff` (өөрчлөгдсөн файлууд) болон зөвшөөрөл дутсан үйлдлүүд хавсрагдана.
- Runner mode: `safe | standard | auto | full`. CEO planning нь read-only tool-тэй (хурдан).
- Invite линк `/join/<code>` → бүртгүүлээд автоматаар нэгдэнэ.
- Runner нэг файл: `curl -fsSLo teamclaude.mjs <app>/teamclaude.mjs` → `node teamclaude.mjs login … && node teamclaude.mjs run`. Шинэчлэх: `npm run build:runner`.
- Migration: `supabase/migrations/0003_live.sql`-ийг SQL Editor дээр ажиллуул.

## Бүтэц
```
supabase/migrations/0001_init.sql   schema + RLS + claim_next_task + maybe_schedule_planning
src/lib/apikey.ts                   tc_live_ key үүсгэх, sha256 hash, Bearer auth
src/lib/orchestrator.ts             CEO/worker prompt угсрах, report/plan хадгалах
src/lib/ingest.ts                   Claude гаралтаас <report>/<plan> JSON задлах
src/app/api/runner/*                runner API: me, claim, tasks/:id/result
src/app/actions.ts                  UI server actions (project, memory, keys, manual mode)
src/app/(app)/projects/[id]         Claude desktop шиг project view: feed + composer + panel
runner/src/index.ts                 teamclaude CLI
```

## Аюулгүй байдал
- API key: plain хэлбэрээр зөвхөн нэг удаа харагдана, DB-д `sha256` hash. Revoke хийх боломжтой.
- RLS: project-ийн гишүүн биш хүн юу ч харахгүй. Task-ыг зөвхөн CEO үүсгэнэ; report-ыг зөвхөн assignee илгээнэ (server шалгана).
- `claim_next_task` нь `FOR UPDATE SKIP LOCKED` — нэг task-ыг 2 runner авахгүй. 2 цагаас удаан гацсан task дахин queue-д орно.
- Worker prompt нь base branch руу шууд push хийхийг хориглоно.
