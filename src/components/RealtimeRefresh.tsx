"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

/**
 * tasks/reports/memories/project_members өөрчлөгдөхөд server component-ыг дахин render хийнэ.
 * Realtime websocket нь tab sleep/сүлжээ тасрах зэрэгт event алгасдаг (мөн silent — алдаа
 * шивэхгүй) тул polling fallback-тай: tab харагдаж байх үед 4с тутам ч шинэчилнэ.
 * `router.refresh()` бол soft refresh тул scroll байрлал хадгалагдана — F5 (hard refresh)
 * шаардлагагүй болгоно.
 */
export function RealtimeRefresh({ projectId }: { projectId: string }) {
  const router = useRouter();
  useEffect(() => {
    const supabase = createClient();
    let t: ReturnType<typeof setTimeout>;
    const refresh = () => {
      clearTimeout(t);
      t = setTimeout(() => router.refresh(), 250);
    };
    const filter = `project_id=eq.${projectId}`;
    const ch = supabase.channel(`project:${projectId}`);
    for (const table of ["tasks", "reports", "memories", "project_members"]) {
      ch.on("postgres_changes", { event: "*", schema: "public", table, filter }, refresh);
    }
    ch.subscribe();

    // websocket event алгасвал ч гэсэн хамгийн ихдээ 4с-ийн дотор баримжаатай байлгана
    const poll = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 4000);

    return () => {
      clearTimeout(t);
      clearInterval(poll);
      supabase.removeChannel(ch);
    };
  }, [projectId, router]);
  return null;
}
