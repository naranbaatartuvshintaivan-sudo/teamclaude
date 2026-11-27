import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { createAdminClient } from "./supabase/admin";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

export function generateApiKey() {
  const bytes = randomBytes(32);
  let body = "";
  for (const b of bytes) body += ALPHABET[b % ALPHABET.length];
  const key = `tc_live_${body}`;
  return { key, prefix: key.slice(0, 14), hash: hashKey(key) };
}

export const hashKey = (key: string) => createHash("sha256").update(key).digest("hex");

/** Bearer API key → user_id. Буруу бол null. */
export async function authenticateRunner(req: Request) {
  const header = req.headers.get("authorization") ?? "";
  const key = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!key.startsWith("tc_live_")) return null;

  const admin = createAdminClient();
  const { data } = await admin
    .from("api_keys")
    .select("id, user_id, revoked_at")
    .eq("key_hash", hashKey(key))
    .maybeSingle();
  if (!data || data.revoked_at) return null;

  // fire-and-forget: last used + online status
  const now = new Date().toISOString();
  void admin.from("api_keys").update({ last_used_at: now }).eq("id", data.id).then();
  void admin.from("profiles").update({ last_seen_at: now }).eq("id", data.user_id).then();

  return { userId: data.user_id as string, admin };
}

export const unauthorized = () =>
  Response.json({ error: "Invalid or revoked API key" }, { status: 401 });
