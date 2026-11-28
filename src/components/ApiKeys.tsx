"use client";

import { useState, useTransition } from "react";
import { Copy, KeyRound, Trash2 } from "lucide-react";
import { createApiKey, revokeApiKey } from "@/app/actions";
import { SetupCommands } from "./SetupCommands";

type Key = { id: string; name: string; prefix: string; last_used_at: string | null; revoked_at: string | null; created_at: string };

export function ApiKeys({ keys, appUrl }: { keys: Key[]; appUrl: string }) {
  const [name, setName] = useState("");
  const [fresh, setFresh] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Түлхүүрийн нэр (жишээ: desktop-pc)" className="input" />
        <button
          disabled={pending}
          className="btn-primary shrink-0"
          onClick={() => start(async () => {
            const r = await createApiKey(name);
            if (r && "key" in r && r.key) setFresh(r.key);
            setName("");
          })}
        >
          <KeyRound className="size-4" /> Generate
        </button>
      </div>

      {fresh && (
        <div className="rounded-xl border border-accent/40 bg-accent/5 p-4 text-sm">
          <p className="font-medium">⚠️ Энэ түлхүүрийг одоо хуулж ав — дахин харагдахгүй (DB-д зөвхөн hash хадгалсан).</p>
          <div className="mt-2 flex items-center gap-2">
            <code className="flex-1 truncate rounded-lg bg-card px-3 py-2 font-mono text-xs">{fresh}</code>
            <button className="btn-outline" onClick={() => navigator.clipboard.writeText(fresh)}><Copy className="size-4" /></button>
          </div>
          <p className="mt-3 mb-1.5 text-xs text-muted">Терминал дээр (key нь доор бэлэн орсон):</p>
          <SetupCommands appUrl={appUrl} apiKey={fresh} />
        </div>
      )}

      <div className="divide-y divide-border rounded-xl border border-border bg-card">
        {keys.length === 0 && <p className="p-4 text-sm text-muted">Түлхүүр алга.</p>}
        {keys.map((k) => (
          <div key={k.id} className="flex items-center gap-3 p-3 text-sm">
            <code className="font-mono text-xs">{k.prefix}…</code>
            <span className="flex-1 truncate">{k.name}</span>
            <span className="text-xs text-muted">
              {k.revoked_at ? "revoked" : k.last_used_at ? `last used ${new Date(k.last_used_at).toLocaleString()}` : "ашиглаагүй"}
            </span>
            {!k.revoked_at && (
              <button className="btn-ghost p-1.5" title="Revoke" onClick={() => start(() => revokeApiKey(k.id))}>
                <Trash2 className="size-4" />
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
