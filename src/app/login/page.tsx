"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Logo } from "@/components/Logo";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const supabase = createClient();
  const redirectTo = typeof window !== "undefined" ? `${window.location.origin}/auth/callback` : undefined;

  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <div className="w-full max-w-sm text-center">
        <Logo className="mx-auto size-10" />
        <h1 className="mt-5 font-serif text-3xl">TeamClaude</h1>
        <p className="mt-2 text-sm text-muted">Найзуудынхаа Claude-уудыг нэг баг болгоё.</p>

        <div className="mt-8 space-y-3 text-left">
          <button
            className="btn-outline w-full py-2.5"
            onClick={() => supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo } })}
          >
            Google-ээр нэвтрэх
          </button>
          <div className="py-1 text-center text-xs text-muted">эсвэл</div>
          {sent ? (
            <p className="rounded-xl bg-hover p-3 text-sm">📬 {email} руу нэвтрэх link илгээлээ.</p>
          ) : (
            <form
              className="space-y-2"
              onSubmit={async (e) => {
                e.preventDefault();
                const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo } });
                if (!error) setSent(true);
                else alert(error.message);
              }}
            >
              <input className="input" type="email" required placeholder="email@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
              <button className="btn-primary w-full py-2.5">Magic link илгээх</button>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
