#!/usr/bin/env node
/**
 * TeamClaude runner
 *   teamclaude login --url https://app.example.com --key tc_live_xxx [--workdir ~/teamclaude-work]
 *   teamclaude whoami
 *   teamclaude run [--once] [--interval 15] [--yolo]
 *
 * Ажиллах зарчим: poll → claim → (git clone/branch) → `claude -p` (stdin prompt) → гаралтыг server руу илгээх.
 * Таны Claude Code нь таны өөрийн account-оор ажиллана. Runner ямар ч token хуваалцахгүй.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

type Config = { url: string; key: string; workdir: string; model?: string; claudeArgs?: string[] };

// TEAMCLAUDE_HOME өөр folder заавал нэг компьютер дээр 2 дахь runner (өөр user) ажиллуулж болно
const CONFIG_DIR = process.env.TEAMCLAUDE_HOME ?? join(homedir(), ".teamclaude");
const CONFIG_PATH = join(CONFIG_DIR, "config.json");
const IS_WIN = process.platform === "win32";

// Default: файл засах + git/npm командыг асуулгүй зөвшөөрнө. --yolo бол бүх permission алгасна.
const DEFAULT_CLAUDE_ARGS = [
  "--permission-mode", "acceptEdits",
  "--allowedTools",
  "Read,Edit,Write,Glob,Grep,Bash(git:*),Bash(gh:*),Bash(npm:*),Bash(pnpm:*),Bash(npx:*),Bash(node:*),Bash(ls:*),Bash(cat:*),Bash(mkdir:*)",
];

// ───────────── utils ─────────────
const args = process.argv.slice(2);
const cmd = args[0];
const flag = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const has = (name: string) => args.includes(`--${name}`);
const log = (...m: unknown[]) => console.log(`[${new Date().toLocaleTimeString()}]`, ...m);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function loadConfig(): Config {
  if (!existsSync(CONFIG_PATH)) {
    console.error("❌ Эхлээд нэвтэр: teamclaude login --url <app-url> --key <tc_live_...>");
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

/** Команд ажиллуулаад stdout буцаана. stdin-ээр текст дамжуулж болно. */
function exec(command: string, argv: string[], opts: { cwd?: string; input?: string; stream?: boolean } = {}) {
  return new Promise<{ code: number; stdout: string; stderr: string }>((resolve) => {
    // Windows дээр claude/git нь .cmd байж болох тул shell хэрэгтэй. Prompt stdin-ээр явдаг тул quoting асуудалгүй.
    // shell=true үед cmd.exe таслал, хаалт, * тэмдэгтийг задлахаас сэргийлж quote хийнэ
    const safeArgv = IS_WIN ? argv.map((a) => (/[\s,()*&|<>^]/.test(a) ? `"${a}"` : a)) : argv;
    const child = spawn(command, safeArgv, { cwd: opts.cwd, shell: IS_WIN, env: process.env });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => { stdout += d; });
    child.stderr.on("data", (d) => { stderr += d; if (opts.stream) process.stderr.write(d); });
    child.on("error", (e) => resolve({ code: 1, stdout, stderr: stderr + String(e) }));
    child.on("close", (code) => resolve({ code: code ?? 1, stdout, stderr }));
    if (opts.input !== undefined) child.stdin.end(opts.input);
    else child.stdin.end();
  });
}

// ───────────── git ─────────────
async function prepareRepo(cfg: Config, project: Claim["project"], branch: string | null) {
  const dir = join(cfg.workdir, project.slug);
  if (!project.repo_url) {
    mkdirSync(dir, { recursive: true });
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

// ───────────── claude ─────────────
type ClaudeJson = { result?: string; total_cost_usd?: number; is_error?: boolean };

async function runClaude(cfg: Config, prompt: string, cwd: string) {
  const claudeArgs = has("yolo") ? ["--dangerously-skip-permissions"] : cfg.claudeArgs ?? DEFAULT_CLAUDE_ARGS;
  // Model: --model flag > config.model > бүтэн ID (alias-ыг env var өөр model руу чиглүүлж болдог тул)
  const model = flag("model") ?? cfg.model ?? "claude-sonnet-5-5";
  const r = await exec("claude", ["-p", "--output-format", "json", "--model", model, ...claudeArgs], { cwd, input: prompt, stream: true });
  try {
    const json = JSON.parse(r.stdout) as ClaudeJson;
    return { output: json.result ?? r.stdout, cost: json.total_cost_usd ?? null, isError: !!json.is_error || r.code !== 0 };
  } catch {
    return { output: `${r.stdout}\n${r.stderr}`.trim() || "claude-ээс гаралт ирсэнгүй", cost: null, isError: true };
  }
}

// ───────────── commands ─────────────
type Claim = {
  task: { id: string; kind: "plan" | "work"; title: string; round: number } | null;
  prompt: string;
  branch: string | null;
  project: { id: string; name: string; repo_url: string | null; base_branch: string; slug: string };
};

async function login() {
  const url = flag("url");
  const key = flag("key");
  if (!url || !key) {
    console.error("Хэрэглээ: teamclaude login --url https://your-app.vercel.app --key tc_live_...");
    process.exit(1);
  }
  const cfg: Config = { url, key, workdir: flag("workdir") ?? join(homedir(), "teamclaude-work") };
  const me = await api<{ profile: { nickname: string } }>(cfg, "/api/runner/me");
  mkdirSync(CONFIG_DIR, { recursive: true });
  writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2), { mode: 0o600 });
  log(`✅ @${me.profile.nickname} нэрээр холбогдлоо. Config: ${CONFIG_PATH}`);
}

async function whoami() {
  const cfg = loadConfig();
  const me = await api<{ profile: { nickname: string } }>(cfg, "/api/runner/me");
  log(`@${me.profile.nickname} · ${cfg.url} · workdir ${cfg.workdir}`);
}

async function runOnce(cfg: Config): Promise<boolean> {
  const claim = await api<Claim>(cfg, "/api/runner/claim", { method: "POST" });
  if (!claim.task) return false;

  const { task, project } = claim;
  log(`🎯 [${project.name}] ${task.kind === "plan" ? "🧠 CEO planning" : "🔧"} ${task.title}`);

  let output: string;
  let cost: number | null = null;
  let isError = false;
  try {
    const cwd = await prepareRepo(cfg, project, claim.branch);
    log(`🤖 claude -p … (cwd: ${cwd}${claim.branch ? `, branch: ${claim.branch}` : ""})`);
    ({ output, cost, isError } = await runClaude(cfg, claim.prompt, cwd));
  } catch (e) {
    output = `Runner алдаа: ${(e as Error).message}`;
    isError = true;
  }

  const res = await api<{ ok: boolean; error?: string; created?: number }>(cfg, `/api/runner/tasks/${task.id}/result`, {
    method: "POST",
    body: JSON.stringify({ output, cost_usd: cost, is_error: isError }),
  });
  if (res.ok) log(task.kind === "plan" ? `✅ Plan илгээгдлээ → ${res.created} task үүслээ` : "✅ Report илгээгдлээ");
  else {
    // Debug: Claude-ийн гаралтыг файлд хадгалаад эхний хэсгийг хэвлэнэ
    const file = join(CONFIG_DIR, "last-output.txt");
    writeFileSync(file, output);
    log(`⚠️ ${res.error ?? "Report блок олдсонгүй — failed гэж бүртгэгдлээ"}`);
    log(`   Claude гаралт (${file}):\n${output.slice(0, 600)}`);
  }
  return true;
}

async function run() {
  const cfg = loadConfig();
  const interval = Number(flag("interval") ?? 15) * 1000;
  const check = await exec("claude", ["--version"]);
  if (check.code !== 0) {
    console.error("❌ `claude` олдсонгүй. npm i -g @anthropic-ai/claude-code && claude (нэвтэр)");
    process.exit(1);
  }
  log(`🚀 Runner эхэллээ · Claude Code ${check.stdout.trim()} · ${cfg.url} · ${interval / 1000}s тутам шалгана`);

  let stop = false;
  process.on("SIGINT", () => { log("👋 Зогсоолоо"); stop = true; process.exit(0); });

  while (!stop) {
    try {
      const worked = await runOnce(cfg);
      if (has("once")) break;
      if (!worked) await sleep(interval);
    } catch (e) {
      log(`⚠️ ${(e as Error).message}`);
      await sleep(interval * 2);
    }
  }
}

const commands: Record<string, () => Promise<void>> = { login, whoami, run };
const fn = commands[cmd ?? ""];
if (!fn) {
  console.log(`teamclaude — TeamClaude runner

  teamclaude login --url <app-url> --key <tc_live_...> [--workdir <dir>]
  teamclaude whoami
  teamclaude run [--once] [--interval 15] [--model sonnet|opus|haiku] [--yolo]`);
  process.exit(cmd ? 1 : 0);
}
fn().catch((e) => { console.error("❌", e.message); process.exit(1); });
