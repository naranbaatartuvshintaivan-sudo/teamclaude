"use client";

import { useState, useTransition } from "react";
import { approveDevice } from "@/app/actions";

export function ConnectApprove({ hash, prefix, name }: { hash: string; prefix: string; name: string }) {
  const [state, setState] = useState<"idle" | "ok" | string>("idle");
  const [pending, start] = useTransition();

  if (state === "ok")
    return (
      <div className="mt-6 rounded-xl bg-emerald-500/10 p-4 text-sm text-emerald-700 dark:text-emerald-400">
        ✅ Холбогдлоо! Терминал руугаа буцаад <code>node teamclaude.mjs run</code> гэж ажиллуул.
      </div>
    );
  return (
    <>
      <button
        disabled={pending}
        className="btn-primary mt-6 w-full justify-center py-2.5"
        onClick={() => start(async () => {
          const r = await approveDevice(hash, prefix, name);
          setState(r?.error ?? "ok");
        })}
      >
        {pending ? "…" : "Зөвшөөрөх"}
      </button>
      {state !== "idle" && <p className="mt-2 text-xs text-red-500">{state}</p>}
    </>
  );
}
