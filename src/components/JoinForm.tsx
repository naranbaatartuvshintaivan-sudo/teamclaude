"use client";
import { useActionState } from "react";
import { joinProject } from "@/app/actions";

export function JoinForm() {
  const [state, action, pending] = useActionState(joinProject, null);
  return (
    <form action={action} className="flex gap-2">
      <input name="code" required placeholder="Invite code" className="input w-40 py-2" />
      <button disabled={pending} className="btn-outline">Нэгдэх</button>
      {state?.error && <span className="self-center text-xs text-red-500">{state.error}</span>}
    </form>
  );
}
