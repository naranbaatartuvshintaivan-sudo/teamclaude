export type Profile = {
  id: string;
  nickname: string;
  display_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  github_username: string | null;
  ai_tools: string[];
  can_run_claude_code: boolean;
  last_seen_at: string | null;
};

export type Project = {
  id: string;
  name: string;
  description: string | null;
  instructions: string;
  repo_url: string | null;
  base_branch: string;
  owner_id: string;
  ceo_id: string;
  round: number;
  status: "active" | "paused" | "completed";
  invite_code: string;
  created_at: string;
};

export type Member = {
  project_id: string;
  user_id: string;
  role: "ceo" | "worker";
  specialty: string | null;
  active: boolean;
  profile?: Profile;
};

export type Task = {
  id: string;
  project_id: string;
  round: number;
  kind: "plan" | "work";
  title: string;
  prompt: string;
  assignee_id: string;
  branch: string | null;
  status: "queued" | "claimed" | "done" | "failed" | "cancelled";
  claimed_at: string | null;
  completed_at: string | null;
  created_at: string;
};

export type Report = {
  id: string;
  task_id: string;
  project_id: string;
  author_id: string;
  status: "done" | "partial" | "failed";
  summary: string;
  done: string[];
  not_done: string[];
  blockers: string[];
  help_needed: string | null;
  links: string[];
  cost_usd: number | null;
  via: "runner" | "manual";
  changes?: string | null; // git diff --stat + patch (runner v0.2+)
  denied_tools?: string[];
  created_at: string;
};

export type Memory = {
  id: string;
  project_id: string;
  author_id: string | null;
  kind: "fact" | "decision" | "note" | "goal";
  content: string;
  source: "human" | "ceo" | "worker";
  created_at: string;
};

export type TaskEvent = {
  id: number;
  task_id: string;
  kind: "status" | "text" | "tool" | "error" | "result";
  content: string;
  created_at: string;
};

export const AI_TOOLS = [
  "Claude Pro",
  "Claude Max",
  "Claude Code",
  "Cursor",
  "ChatGPT",
  "Codex",
  "Gemini",
  "Grok",
  "GitHub Copilot",
  "v0",
] as const;

export const isOnline = (p?: Pick<Profile, "last_seen_at"> | null) =>
  !!p?.last_seen_at && Date.now() - new Date(p.last_seen_at).getTime() < 2 * 60_000;
