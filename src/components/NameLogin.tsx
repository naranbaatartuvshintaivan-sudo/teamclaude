"use client";

import { useActionState, useEffect, useState } from "react";
import { nameLogin } from "@/app/login/actions";

/** Нэр бичээд орох form. Invite хуудсан дээр code-ийг нууцаар дамжуулна. */
export function NameLogin({ next, code, cta = "Орох" }: { next?: string; code?: string; cta?: string }) {
  const [state, action, pending] = useActionState(nameLogin, null);
  const [name, setName] = useState("");
  const [nextParam, setNextParam] = useState(next ?? "");

  useEffect(() => {
    if (next) return;
    const n = new URLSearchParams(window.location.search).get("next");
    if (n && n.startsWith("/") && !n.startsWith("//")) setNextParam(n);
  }, [next]);

  return (
    <form action={action} className="space-y-2 text-left">
      <input type="hidden" name="next" value={nextParam} />
      <input
        className="input py-3 text-[15px]"
        name="name"
        required
        minLength={2}
        maxLength={40}
        autoFocus
        autoComplete="nickname"
        placeholder="Нэрээ бич (жишээ: Мөрөн)"
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      {code ? (
        <input type="hidden" name="code" value={code} />
      ) : (
        state?.needCode && <input className="input" name="code" required autoComplete="off" placeholder="Project-ийн invite code (8 тэмдэгт)" />
      )}
      {state?.error && <p className="rounded-xl bg-red-500/10 p-3 text-sm text-red-600">⚠️ {state.error}</p>}
      <button disabled={pending} className="btn-primary w-full justify-center py-3 text-[15px]">
        {pending ? "…" : cta}
      </button>
      <p className="text-center text-xs text-muted">Нууц үг, email хэрэггүй. Энэ browser дараа нь чамайг санана.</p>
    </form>
  );
}
