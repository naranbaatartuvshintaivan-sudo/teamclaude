"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

type OS = "win" | "unix";

/** Runner-ийг 4 мөрөөр суулгаж асаах тушаал (key-тэй бол бүрэн бэлэн) */
export function SetupCommands({ appUrl, apiKey }: { appUrl: string; apiKey?: string }) {
  const [os, setOs] = useState<OS>("win");
  const [copied, setCopied] = useState(false);
  const curl = os === "win" ? "curl.exe" : "curl";
  // Эхлээд тусдаа хавтас руу орно — C:\Windows\system32 дээр (Admin terminal) ажиллуулбал файл олдохгүй болдог
  const lines = [
    os === "win" ? `mkdir -Force $HOME\\teamclaude | Out-Null; cd $HOME\\teamclaude` : `mkdir -p ~/teamclaude && cd ~/teamclaude`,
    `${curl} -fsSLo teamclaude.mjs ${appUrl}/teamclaude.mjs`,
    apiKey ? `node teamclaude.mjs login --url ${appUrl} --key ${apiKey}` : `node teamclaude.mjs login --url ${appUrl}`,
    `node teamclaude.mjs run`,
  ];
  const text = lines.join("\n");

  return (
    <div className="rounded-xl bg-hover p-3">
      <div className="mb-2 flex items-center gap-1 text-xs">
        {(["win", "unix"] as OS[]).map((o) => (
          <button key={o} onClick={() => setOs(o)} className={`rounded-lg px-2 py-1 ${os === o ? "bg-card shadow-sm" : "text-muted"}`}>
            {o === "win" ? "Windows (PowerShell)" : "Mac / Linux"}
          </button>
        ))}
        <button
          className="btn-outline ml-auto py-1 text-xs"
          onClick={async () => {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />} {copied ? "Хуулагдлаа" : "Бүгдийг хуулах"}
        </button>
      </div>
      <pre className="overflow-x-auto whitespace-pre font-mono text-xs leading-6">{text}</pre>
      <p className="mt-2 text-[11px] text-muted">
        PowerShell дээр мөр бүрийг дараалан paste хий (<code>&amp;&amp;</code> хэрэглэхгүй). Энгийн (Admin биш) PowerShell нээ. Дараа нь дахин асаахдаа эхний мөр + сүүлийн мөрийг л ажиллуулна.
        {!apiKey && " login хийхэд browser нээгдэнэ → \"Зөвшөөрөх\" дармагц холбогдоно (key хуулах шаардлагагүй)."}
        Илүү эрх: <code>node teamclaude.mjs run --mode auto</code>.
      </p>
    </div>
  );
}
