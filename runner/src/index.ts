#!/usr/bin/env node
/**
 * TeamClaude runner (нэг файл, dependency байхгүй — Node 20+ л хэрэгтэй)
 *
 *   node teamclaude.mjs login            ← browser нээгдэнэ, "Зөвшөөрөх" дарахад л холбогдоно
 *   node teamclaude.mjs login --key tc_live_xxx [--url https://…]   ← key-гээр шууд
 *   node teamclaude.mjs run [--mode safe|standard|auto|full] [--model claude-sonnet-5-5] [--once]
 *   node teamclaude.mjs whoami
 *
 * Ажиллах зарчим: long-poll claim → (git workspace) → `claude -p` stream-json → алхам бүрийг live log болгож
 * сайт руу илгээнэ → дуусахад report + өөрчлөгдсөн файлууд (git diff) илгээнэ.
 * Таны Claude Code таны өөрийн account-оор ажиллана. Runner ямар ч Claude token хуваалцахгүй.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash, randomBytes } from "node:crypto";
import { homedir, hostname } from "node:os";
import { join, relative, isAbsolute } from "node:path";

const VERSION = "0.3.1";
const DEFAULT_URL = "https://teamclaude.vercel.app";

type Mode = "safe" | "standard" | "auto" | "full";
type Config = { url: string; key: string; workdir: string; model?: string; mode?: Mode; claudeArgs?: string[] };

// TEAMCLAUDE_HOME өөр folder заавал нэг компьютер дээр 2 дахь runner (өөр user) ажиллуулж болно
const CONFIG_DIR = process.env.TEAMCLAUDE_HOME ?? join(homedir(), ".teamclaude");
const CONFIG_PATH = join(CONFIG_DIR, "config.json");
const IS_WIN = process.platform === "win32";
const EMPTY_TREE = "4b825dc642cb6eb9a060e54bf8d69288fbee4904";

// ───────────── permission modes ─────────────
const BASE_TOOLS = "Read,Edit,Write,MultiEdit,NotebookEdit,Glob,Grep,TodoWrite";
const bash = (cmds: string[]) => cmds.map((c) => `Bash(${c})`).join(",");
const MODE_ARGS: Record<Mode, string[]> = {
  // Зөвхөн файл засах + git commit. Package суулгах, сүлжээ хэрэглэхгүй.
  safe: [
    "--permission-mode", "acceptEdits",
    "--allowedTools", `${BASE_TOOLS},${bash(["git status:*", "git diff:*", "git log:*", "git add:*", "git commit:*", "ls:*", "cat:*", "pwd"])}`,
  ],
  // Default: dev workflow-д хэрэгтэй бүх команд (branch нээх, npm, npx playwright screenshot, python…)
  standard: [
    "--permission-mode", "acceptEdits",
    "--allowedTools",
    `${BASE_TOOLS},WebFetch,WebSearch,${bash([
      "cd:*", "git:*", "gh:*", "npm:*", "pnpm:*", "yarn:*", "bun:*", "npx:*", "node:*",
      "python:*", "python3:*", "pip:*", "ls:*", "cat:*", "head:*", "tail:*", "mkdir:*", "cp:*", "mv:*",
      "touch:*", "echo:*", "pwd", "find:*", "grep:*", "wc:*", "sed:*", "sort:*",
    ])}`,
  ],
  // Claude Code-ийн auto mode: classifier аюулгүй үйлдлийг өөрөө зөвшөөрнө (account дээр идэвхтэй байх ёстой)
  auto: ["--permission-mode", "auto"],
  // Бүх permission алгасна — зөвхөн итгэлтэй repo/машин дээр
  full: ["--dangerously-skip-permissions"],
};
// CEO зөвхөн уншаад төлөвлөнө → read-only tool, хурдан
const PLAN_ARGS = ["--permission-mode", "dontAsk", "--allowedTools", "Read,Glob,Grep"];

// ───────────── utils ─────────────
const args = process.argv.slice(2);
const cmd = args[0];
const flag = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const has = (name: string) => args.includes(`--${name}`);
const ts = () => new Date().toLocaleTimeString();
const log = (...m: unknown[]) => console.log(`[${ts()}]`, ...m);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const one = (s: string, n = 160) => s.replace(/\s+/g, " ").trim().slice(0, n);

function loadConfig(): Config {
  if (!existsSync(CONFIG_PATH)) {
    console.error("❌ Эхлээд холбогд: node teamclaude.mjs login");
    process.exit(1);
  }
  return JSON.parse(readFileSync(CONFIG_PATH, "utf8"));
}

async function api<T>(cfg: Config, path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${cfg.url.replace(/\/$/, "")}${path}`, {
    ...init,
    headers: { "content-type": "application/json", authorization: `Bearer ${cfg.key}`, ...init.headers },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok && res.status !== 422) throw new Error(`${res.status} ${JSON.stringify(body)}`);
  return body as T;
}

/** Windows дээр cmd.exe таслал, хаалт, * тэмдэгтийг задлахаас сэргийлж quote хийнэ */
const winQuote = (argv: string[]) => (IS_WIN ? argv.map((a) => (/[\s,()*&|<>^]/.test(a) ? `"${a}"` : a)) : argv);

function spawnCmd(command: string, argv: string[], cwd?: string) {
  // Windows дээр claude/git нь .cmd байж болох тул shell хэрэгтэй. Prompt stdin-ээр явдаг тул quoting асуудалгүй.
  return spawn(command, winQuote(argv), { cwd, shell: IS_WIN, env: process.env });
}

/** Команд ажиллуулаад stdout буцаана */
function exec(command: string, argv: string[], opts: { cwd?: string; input?: string } = {}) {
  return new Promise<{ code: number; stdout: string; stderr: string }>((resolve) => {
    const child = spawnCmd(command, argv, opts.cwd);
    let stdout = "";
    let stderr = "";
    child.stdout!.on("data", (d) => { stdout += d; });
    child.stderr!.on("data", (d) => { stderr += d; });
    child.on("error", (e) => resolve({ code: 1, stdout, stderr: stderr + String(e) }));
    child.on("close", (code) => resolve({ code: code ?? 1, stdout, stderr }));
    child.stdin!.end(opts.input ?? "");
  });
}

function killTree(child: ChildProcess) {
  if (!child.pid) return;
  if (IS_WIN) spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"]);
  else child.kill("SIGTERM");
}

// ───────────── live log ─────────────
type Ev = { kind: "status" | "text" | "tool" | "error" | "result"; content: string };
const ICON: Record<Ev["kind"], string> = { status: "•", text: "💬", tool: "🔧", error: "⚠️", result: "🏁" };

class LiveLog {
  private queue: Ev[] = [];
  private lastPost = Date.now();
  private timer: ReturnType<typeof setInterval>;
  cancelled = false;
  onCancel?: () => void;

  constructor(private cfg: Config, private taskId: string) {
    this.timer = setInterval(() => void this.flush(), 2000);
  }
  push(e: Ev) {
    console.log(`  ${ICON[e.kind]} ${one(e.content, 200)}`);
    this.queue.push(e);
    if (this.queue.length >= 20) void this.flush();
  }
  async flush(force = false) {
    // 20с юу ч болоогүй ч heartbeat илгээнэ (online харагдах + цуцалсан эсэхийг шалгах)
    if (!this.queue.length && !force && Date.now() - this.lastPost < 20_000) return;
    const events = this.queue.splice(0, 100);
    this.lastPost = Date.now();
    try {
      const r = await api<{ ok: boolean; cancelled?: boolean }>(this.cfg, `/api/runner/tasks/${this.taskId}/events`, {
        method: "POST",
        body: JSON.stringify({ events }),
      });
      if (r.cancelled && !this.cancelled) {
        this.cancelled = true;
        log("🛑 CEO task-ыг цуцаллаа → Claude-ийг зогсоож байна");
        this.onCancel?.();
      }
    } catch {
      // Сервер 0003 migration-гүй эсвэл сүлжээ тасарсан — live log-гүйгээр үргэлжлүүлнэ
    }
  }
  async close() {
    clearInterval(this.timer);
    await this.flush(true);
  }
}

/** Tool-ын input-ыг нэг мөр болгоно: "Edit src/app/page.tsx", "$ npm run build" */
function describeTool(name: string, input: Record<string, unknown>, cwd: string) {
  const file = (p: unknown) => {
    const s = String(p ?? "");
    return isAbsolute(s) ? relative(cwd, s) || s : s;
  };
  switch (name) {
    case "Bash":
    case "PowerShell":
      return `$ ${one(String(input.command ?? ""), 200)}`;
    case "Read":
    case "Edit":
    case "MultiEdit":
    case "Write":
    case "NotebookEdit":
      return `${name} ${file(input.file_path ?? input.notebook_path)}`;
    case "Glob":
    case "Grep":
      return `${name} ${one(String(input.pattern ?? ""), 120)}`;
    case "WebFetch":
      return `WebFetch ${input.url}`;
    case "WebSearch":
      return `WebSearch "${one(String(input.query ?? ""), 120)}"`;
    case "TodoWrite": {
      const todos = (input.todos as { content: string; status: string }[] | undefined) ?? [];
      const mark = (s: string) => (s === "completed" ? "✓" : s === "in_progress" ? "▶" : "○");
      return `Todo: ${todos.map((t) => `${mark(t.status)} ${one(t.content, 60)}`).join(" · ")}`;
    }
    case "Task":
    case "Agent":
      return `Subagent: ${one(String(input.description ?? input.prompt ?? ""), 120)}`;
    default:
      return `${name} ${one(JSON.stringify(input), 120)}`;
  }
}

// ───────────── git ─────────────
async function prepareRepo(cfg: Config, project: Claim["project"], branch: string | null) {
  const dir = join(cfg.workdir, project.slug);
  if (!project.repo_url) {
    mkdirSync(dir, { recursive: true });
    // Repo байхгүй ч git init хийнэ → юу өөрчлөгдсөнийг diff-ээр харуулж чадна
    if (!existsSync(join(dir, ".git"))) await exec("git", ["init", "-q"], { cwd: dir });
    if (branch) await exec("git", ["checkout", "-q", "-B", branch], { cwd: dir });
    return dir;
  }
  if (!existsSync(join(dir, ".git"))) {
    log(`📥 clone ${project.repo_url}`);
    mkdirSync(cfg.workdir, { recursive: true });
    const r = await exec("git", ["clone", project.repo_url, dir]);
    if (r.code !== 0) throw new Error(`git clone failed: ${r.stderr}`);
  }
  await exec("git", ["fetch", "origin", "--prune"], { cwd: dir });
  const base = `origin/${project.base_branch}`;
  if (branch) {
    // Branch remote дээр байвал түүнээс, үгүй бол base-ээс үүсгэнэ
    const remote = await exec("git", ["rev-parse", "--verify", `origin/${branch}`], { cwd: dir });
    const r = await exec("git", ["checkout", "-B", branch, remote.code === 0 ? `origin/${branch}` : base], { cwd: dir });
    if (r.code !== 0) throw new Error(`git checkout failed: ${r.stderr}`);
  } else {
    await exec("git", ["checkout", "--detach", base], { cwd: dir });
  }
  return dir;
}

async function headSha(cwd: string) {
  const r = await exec("git", ["rev-parse", "HEAD"], { cwd });
  return r.code === 0 ? r.stdout.trim() : EMPTY_TREE;
}

/** Task эхлэхээс хойш юу өөрчлөгдсөн: commit-ууд + diff stat + patch (таслагдсан) */
async function collectChanges(cwd: string, start: string): Promise<string | null> {
  if (!existsSync(join(cwd, ".git"))) return null;
  await exec("git", ["add", "-A", "-N"], { cwd }); // untracked файлуудыг diff-д харагдуулна (index-д зөвхөн intent)
  const stat = (await exec("git", ["diff", "--stat=120", start], { cwd })).stdout.trim();
  if (!stat) return null;
  const commits = start === EMPTY_TREE
    ? (await exec("git", ["log", "--oneline", "-20"], { cwd })).stdout.trim()
    : (await exec("git", ["log", "--oneline", `${start}..HEAD`], { cwd })).stdout.trim();
  let patch = (await exec("git", ["diff", start], { cwd })).stdout;
  if (patch.length > 120_000) patch = `${patch.slice(0, 120_000)}\n… (таслагдсан)`;
  const statLines = stat.split("\n");
  const statShort = statLines.length > 60 ? [...statLines.slice(0, 59), `… +${statLines.length - 60} мөр`, statLines.at(-1)].join("\n") : stat;
  return [commits && `# commits\n${commits}`, `# files\n${statShort}`, `# diff\n${patch}`].filter(Boolean).join("\n\n");
}

// ───────────── claude ─────────────
type RunResult = { output: string; cost: number | null; isError: boolean; denied: string[] };

function runClaude(cfg: Config, kind: "plan" | "work", prompt: string, cwd: string, live: LiveLog): Promise<RunResult> {
  const mode: Mode = has("yolo") ? "full" : ((flag("mode") as Mode) ?? cfg.mode ?? "standard");
  const permArgs = kind === "plan" ? PLAN_ARGS : cfg.claudeArgs ?? MODE_ARGS[mode] ?? MODE_ARGS.standard;
  // Model: --model flag > config.model > бүтэн ID (alias-ыг env var өөр model руу чиглүүлж болдог тул)
  const model = flag("model") ?? cfg.model ?? "claude-sonnet-5-5";
  const argv = ["-p", "--output-format", "stream-json", "--verbose", "--model", model, ...permArgs];

  return new Promise((resolve) => {
    const child = spawnCmd("claude", argv, cwd);
    live.onCancel = () => killTree(child);
    let buf = "";
    let stderr = "";
    let lastText = "";
    let result: { result?: string; total_cost_usd?: number; is_error?: boolean; permission_denials?: { tool_name: string; tool_input: Record<string, unknown> }[] } | null = null;

    const handle = (line: string) => {
      let o: any;
      try { o = JSON.parse(line); } catch { return; }
      if (o.type === "system" && o.subtype === "init") {
        live.push({ kind: "status", content: `Claude Code эхэллээ · ${o.model ?? model} · ${kind === "plan" ? "plan (read-only)" : mode}` });
      } else if (o.type === "assistant" && !o.parent_tool_use_id) {
        for (const c of o.message?.content ?? []) {
          if (c.type === "text" && c.text?.trim()) {
            lastText = c.text;
            // <report>/<plan> JSON-ийг live log-д бүтнээр нь хаяхгүй
            const t = c.text.replace(/<(report|plan)>[\s\S]*?<\/\1>/g, "[$1 JSON]");
            live.push({ kind: "text", content: t.slice(0, 600) });
          } else if (c.type === "tool_use") {
            live.push({ kind: "tool", content: describeTool(c.name, c.input ?? {}, cwd) });
          }
        }
      } else if (o.type === "user" && !o.parent_tool_use_id) {
        for (const c of o.message?.content ?? []) {
          if (c.type === "tool_result" && c.is_error) {
            const text = typeof c.content === "string" ? c.content : JSON.stringify(c.content);
            live.push({ kind: "error", content: text.slice(0, 400) });
          }
        }
      } else if (o.type === "result") {
        result = o;
      }
    };

    child.stdout!.on("data", (d) => {
      buf += d;
      let i: number;
      while ((i = buf.indexOf("\n")) >= 0) {
        handle(buf.slice(0, i));
        buf = buf.slice(i + 1);
      }
    });
    child.stderr!.on("data", (d) => { stderr += d; process.stderr.write(d); });
    child.on("error", (e) => { stderr += String(e); });
    child.on("close", (code) => {
      if (buf.trim()) handle(buf);
      const r = result as typeof result;
      const denied = (r?.permission_denials ?? []).map((p) => describeTool(p.tool_name, p.tool_input ?? {}, cwd));
      if (live.cancelled) {
        resolve({ output: "Task цуцлагдсан тул runner Claude-ийг зогсоолоо.", cost: null, isError: true, denied });
      } else if (r) {
        resolve({ output: r.result ?? lastText, cost: r.total_cost_usd ?? null, isError: !!r.is_error || code !== 0, denied });
      } else {
        resolve({ output: `${lastText}\n${stderr}`.trim() || "claude-ээс гаралт ирсэнгүй", cost: null, isError: true, denied });
      }
    });
    child.stdin!.end(prompt);
  });
}

// ───────────── commands ─────────────
type Claim = {
  task: { id: string; kind: "plan" | "work"; title: string; round: number } | null;
  waited?: number;
  prompt: string;
  branch: string | null;
  project: { id: string; name: string; repo_url: string | null; base_branch: string; slug: string };
};

async function checkVersion(cfg: Config) {
  const me = await api<{ profile: { nickname: string }; runner_version?: string }>(cfg, "/api/runner/me");
  if (me.runner_version && me.runner_version !== VERSION) {
    log(`⬆️  Шинэ runner гарсан (${VERSION} → ${me.runner_version}). Шинэчлэх: curl -fsSLo teamclaude.mjs ${cfg.url.replace(/\/$/, "")}/teamclaude.mjs`);
  }
  return me;
}

/** Browser нээх (Windows: rundll32 нь URL доторх & тэмдэгтийг зөв дамжуулна) */
function openBrowser(url: string) {
  const [c, a] = IS_WIN ? ["rundll32", ["url.dll,FileProtocolHandler", url]] : process.platform === "darwin" ? ["open", [url]] : ["xdg-open", [url]];
  try {
    spawn(c, a, { stdio: "ignore", detached: true }).on("error", () => {}).unref();
  } catch {
    // browser нээгдэхгүй бол хэрэглэгч URL-ыг өөрөө нээнэ
  }
}

/**
 * Device login: key-г ЭНЭ компьютер дээр үүсгэнэ, server руу зөвхөн sha256 hash-ыг browser-оор дамжуулна.
 * Хэрэглэгч сайт дээр "Зөвшөөрөх" дармагц тэр hash түүний account-д бүртгэгдэж, runner холбогдоно.
 * Plain key сүлжээгээр хэзээ ч copy-paste хийгдэхгүй.
 */
async function deviceLogin(url: string): Promise<string> {
  const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const key = `tc_live_${[...randomBytes(32)].map((b) => ALPHABET[b % ALPHABET.length]).join("")}`;
  const hash = createHash("sha256").update(key).digest("hex");
  const code = `${hash.slice(0, 4)}-${hash.slice(4, 8)}`.toUpperCase();
  const name = hostname().slice(0, 40);
  const link = `${url.replace(/\/$/, "")}/connect?h=${hash}&p=${key.slice(0, 14)}&n=${encodeURIComponent(name)}`;

  console.log(`\n  🔗 Browser дээр энэ компьютерийг зөвшөөр:\n     ${link}\n\n  Шалгах код: ${code}  (сайт дээр яг ийм код харагдах ёстой)\n`);
  openBrowser(link);

  const cfg: Config = { url, key, workdir: "" };
  const deadline = Date.now() + 10 * 60_000;
  while (Date.now() < deadline) {
    await sleep(2000);
    try {
      await api(cfg, "/api/runner/me");
      return key; // 200 → зөвшөөрөгдсөн
    } catch {
      // 401 → хараахан зөвшөөрөөгүй
    }
  }
  throw new Error("10 минутын дотор зөвшөөрсөнгүй. Дахин: node teamclaude.mjs login");
}

async function login() {
  const url = flag("url") ?? DEFAULT_URL;
  const key = flag("key") ?? (await deviceLogin(url));
  const cfg: Config = { url, key, workdir: flag("workdir") ?? join(homedir(), "teamclaude-work") };
  const mode = flag("mode") as Mode | undefined;
  if (mode) cfg.mode = mode;
  if (flag("model")) cfg.model = flag("model");
  const me = await checkVersion(cfg);
  mkdirSync(CONFIG_DIR, { recursive: true });
  writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2), { mode: 0o600 });
  log(`✅ @${me.profile.nickname} нэрээр холбогдлоо. Config: ${CONFIG_PATH}`);
  log(`   Дараа нь: node teamclaude.mjs run`);
}

async function whoami() {
  const cfg = loadConfig();
  const me = await checkVersion(cfg);
  log(`@${me.profile.nickname} · ${cfg.url} · workdir ${cfg.workdir} · mode ${cfg.mode ?? "standard"} · runner ${VERSION}`);
}

async function runOnce(cfg: Config): Promise<"worked" | "idle" | "idle-fast"> {
  const claim = await api<Claim>(cfg, "/api/runner/claim?wait=25", { method: "POST" });
  if (!claim.task) return claim.waited ? "idle-fast" : "idle"; // waited → server аль хэдийн хүлээсэн

  const { task, project } = claim;
  const started = Date.now();
  log(`🎯 [${project.name}] ${task.kind === "plan" ? "🧠 CEO planning" : "🔧"} ${task.title}`);
  const live = new LiveLog(cfg, task.id);

  let res: RunResult = { output: "", cost: null, isError: true, denied: [] };
  let changes: string | null = null;
  try {
    const cwd = await prepareRepo(cfg, project, claim.branch);
    const start = await headSha(cwd);
    live.push({ kind: "status", content: `Workspace: ${cwd}${claim.branch ? ` · branch ${claim.branch}` : ""}` });
    res = await runClaude(cfg, task.kind, claim.prompt, cwd, live);
    if (task.kind === "work") changes = await collectChanges(cwd, start).catch(() => null);
  } catch (e) {
    res = { output: `Runner алдаа: ${(e as Error).message}`, cost: null, isError: true, denied: [] };
    live.push({ kind: "error", content: res.output });
  }
  const mins = ((Date.now() - started) / 60000).toFixed(1);
  live.push({ kind: "result", content: `${res.isError ? "Алдаатай" : "Дууслаа"} · ${mins} мин${res.cost != null ? ` · ≈$${res.cost.toFixed(3)} API үнэлгээ` : ""}${res.denied.length ? ` · ${res.denied.length} үйлдэлд зөвшөөрөл дутсан` : ""}` });
  await live.close();

  if (live.cancelled) return "worked";
  const out = await api<{ ok: boolean; error?: string; created?: number }>(cfg, `/api/runner/tasks/${task.id}/result`, {
    method: "POST",
    body: JSON.stringify({ output: res.output, cost_usd: res.cost, is_error: res.isError, changes, denied_tools: res.denied }),
  });
  if (out.ok) log(task.kind === "plan" ? `✅ Plan илгээгдлээ → ${out.created} task үүслээ` : "✅ Report илгээгдлээ");
  else {
    const file = join(CONFIG_DIR, "last-output.txt");
    writeFileSync(file, res.output);
    log(`⚠️ ${out.error ?? "Report блок олдсонгүй — failed гэж бүртгэгдлээ"}`);
    log(`   Claude гаралт (${file}):\n${res.output.slice(0, 600)}`);
  }
  if (res.denied.length) log(`🔒 Зөвшөөрөл дутсан: ${res.denied.join(" | ")}\n   → Илүү эрх өгөх бол: node teamclaude.mjs run --mode auto (эсвэл --mode full)`);
  return "worked";
}

async function run() {
  const cfg = loadConfig();
  const check = await exec("claude", ["--version"]);
  if (check.code !== 0) {
    console.error("❌ `claude` олдсонгүй. npm i -g @anthropic-ai/claude-code && claude (нэвтэр)");
    process.exit(1);
  }
  const me = await checkVersion(cfg);
  const mode = has("yolo") ? "full" : flag("mode") ?? cfg.mode ?? "standard";
  log(`🚀 @${me.profile.nickname} · runner ${VERSION} · Claude Code ${check.stdout.trim()} · mode ${mode}`);
  log(`   Task хүлээж байна… (ирмэгц шууд эхэлнэ, Ctrl+C зогсооно)`);

  process.on("SIGINT", () => { log("👋 Зогсоолоо"); process.exit(0); });

  // Idle үед (task ирэхгүй үед) ямар ч мөр хэвлэгдэхгүй тул "зогссон юм шиг" санагддаг —
  // ~60с тутамд нэг амьд байгаагаа мэдэгдэх мөр хэвлэнэ.
  let lastHeartbeat = Date.now();
  for (;;) {
    try {
      const r = await runOnce(cfg);
      if (has("once") && r === "worked") break;
      if (r === "idle") await sleep(Number(flag("interval") ?? 10) * 1000); // хуучин server (long-poll-гүй)
      if (r === "idle" || r === "idle-fast") {
        if (Date.now() - lastHeartbeat > 60_000) {
          log("⏳ Хүлээж байна… (амьд, task ирмэгц эхэлнэ)");
          lastHeartbeat = Date.now();
        }
      } else {
        lastHeartbeat = Date.now();
      }
    } catch (e) {
      log(`⚠️ ${(e as Error).message}`);
      await sleep(15_000);
    }
  }
}

const commands: Record<string, () => Promise<void>> = { login, whoami, run };
const fn = commands[cmd ?? ""];
if (has("version") || cmd === "version") {
  console.log(VERSION);
} else if (!fn) {
  console.log(`teamclaude ${VERSION} — TeamClaude runner

  node teamclaude.mjs login                      browser дээр "Зөвшөөрөх" дарахад холбогдоно
  node teamclaude.mjs login --key <tc_live_...>  key-гээр шууд  [--url ${DEFAULT_URL}] [--mode standard]
  node teamclaude.mjs run   [--mode safe|standard|auto|full] [--model <id>] [--once]
  node teamclaude.mjs whoami

  Mode:  safe      файл засах + git commit л
         standard  (default) git branch, npm/npx/node, python, web fetch
         auto      Claude Code auto mode (аюулгүй үйлдлийг өөрөө зөвшөөрнө)
         full      бүх permission алгасна (--yolo)`);
  process.exit(cmd ? 1 : 0);
} else {
  fn().catch((e) => { console.error("❌", e.message); process.exit(1); });
}
