"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Logo } from "@/components/Logo";

type Mode = "signin" | "signup" | "magic";

export default function LoginPage() {
  const supabase = createClient();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [info, setInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [next, setNext] = useState<string | null>(null);

  useEffect(() => {
    // callback-аас ирсэн алдаа (?error=...) эсвэл hash (#error_description=...) харуулна
    const q = new URLSearchParams(window.location.search).get("error");
    const h = new URLSearchParams(window.location.hash.slice(1)).get("error_description");
    if (q || h) setError(q || h);
    // Invite линкээс ирсэн бол (?next=/join/abc/accept) нэвтэрсний дараа тийш нь буцаана
    const n = new URLSearchParams(window.location.search).get("next");
    if (n && n.startsWith("/") && !n.startsWith("//")) {
      setNext(n);
      if (/^\/join\/[a-zA-Z0-9]+\/accept$/.test(n)) {
        setMode("signup");
        // Шинэ хэрэглэгч эхлээд профайл үүсгэнэ → дараа нь энэ cookie-гоор урилгад буцна
        document.cookie = `tc_next=${n}; path=/; max-age=3600; samesite=lax`;
      }
    }
  }, []);

  const redirectTo = () => `${window.location.origin}/auth/callback${next ? `?next=${encodeURIComponent(next)}` : ""}`;
  // Session cookie-г server тал шууд уншихын тулд full reload хийнэ
  const goIn = () => window.location.assign(next ?? "/projects");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        goIn();
      } else if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: redirectTo() } });
        if (error) throw error;
        if (data.session) goIn();
        else setInfo("📬 Баталгаажуулах мэйл илгээлээ. (Supabase дээр Confirm email унтраавал шууд нэвтэрнэ.)");
      } else {
        const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo() } });
        if (error) throw error;
        setInfo(`📬 ${email} руу link илгээлээ. Link-ийг ЭНЭ browser дээр нээгээрэй.`);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <div className="w-full max-w-sm text-center">
        <Logo className="mx-auto size-10" />
        <h1 className="mt-5 font-serif text-3xl">TeamClaude</h1>
        <p className="mt-2 text-sm text-muted">Найзуудынхаа Claude-уудыг нэг баг болгоё.</p>

        {next?.startsWith("/join/") && (
          <p className="mt-6 rounded-xl border border-accent/40 bg-accent/5 p-3 text-left text-sm">
            👋 Чамайг баг руу урьсан байна. Бүртгүүлээд (эсвэл нэвтрээд) шууд нэгдэнэ.
          </p>
        )}
        {error && <p className="mt-6 rounded-xl bg-red-500/10 p-3 text-left text-sm text-red-600">⚠️ {error}</p>}
        {info && <p className="mt-6 rounded-xl bg-hover p-3 text-left text-sm">{info}</p>}

        <button
          className="btn-primary mt-6 w-full justify-center gap-2 py-3 text-[15px]"
          onClick={async () => {
            setError(null);
            const { error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: redirectTo() } });
            if (error) setError(error.message.includes("not enabled") ? "Google нэвтрэлт Supabase дээр хараахан асаагүй байна — email-ээр орно уу." : error.message);
          }}
        >
          <svg viewBox="0 0 24 24" className="size-5 rounded-full bg-white p-0.5" aria-hidden="true">
            <path fill="#4285F4" d="M22.6 12.3c0-.8-.1-1.5-.2-2.3H12v4.3h5.9a5 5 0 0 1-2.2 3.3v2.7h3.6c2.1-1.9 3.3-4.8 3.3-8z" />
            <path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.7c-1 .7-2.2 1.1-3.7 1.1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.8A11 11 0 0 0 12 23z" />
            <path fill="#FBBC05" d="M5.8 14.2a6.6 6.6 0 0 1 0-4.3V7.1H2.1a11 11 0 0 0 0 9.9l3.7-2.8z" />
            <path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.2-3.2A11 11 0 0 0 2.1 7.1l3.7 2.8C6.7 7.3 9.1 5.4 12 5.4z" />
          </svg>
          Google-ээр үргэлжлүүлэх
        </button>
        <p className="mt-2 text-xs text-muted">Нэг товч — бүртгэл, профайл автоматаар үүснэ.</p>

        <div className="my-5 flex items-center gap-3 text-xs text-muted">
          <div className="h-px flex-1 bg-border" /> эсвэл email-ээр <div className="h-px flex-1 bg-border" />
        </div>

        <div className="flex gap-1 rounded-xl bg-hover p-1 text-sm">
          {(["signin", "signup"] as Mode[]).map((m) => (
            <button key={m} onClick={() => setMode(m)} className={`flex-1 rounded-lg py-1.5 ${mode === m ? "bg-card shadow-sm" : "text-muted"}`}>
              {m === "signin" ? "Нэвтрэх" : "Бүртгүүлэх"}
            </button>
          ))}
        </div>

        <form onSubmit={submit} className="mt-4 space-y-2 text-left">
          <input className="input" type="email" required autoComplete="email" placeholder="email@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          {mode !== "magic" && (
            <input className="input" type="password" required minLength={6} autoComplete={mode === "signup" ? "new-password" : "current-password"}
              placeholder="Нууц үг (6+ тэмдэгт)" value={password} onChange={(e) => setPassword(e.target.value)} />
          )}
          <button disabled={busy} className="btn-outline w-full justify-center py-2.5">
            {busy ? "…" : mode === "signin" ? "Нэвтрэх" : mode === "signup" ? "Бүртгүүлэх" : "Magic link илгээх"}
          </button>
        </form>

        <div className="mt-4 flex flex-col gap-2 text-sm">
          <button className="text-xs text-muted hover:text-fg" onClick={() => setMode(mode === "magic" ? "signin" : "magic")}>
            {mode === "magic" ? "← Нууц үгээр нэвтрэх" : "Magic link-ээр нэвтрэх"}
          </button>
        </div>
      </div>
    </main>
  );
}
