"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

/** tasks/reports/memories өөрчлөгдөхөд server component-ыг дахин render хийнэ */
export function RealtimeRefresh({ projectId }: { projectId: string }) {
  const router = useRouter();
  useEffect(() => {
    const supabase = createClient();
    let t: ReturnType<typeof setTimeout>;
    const refresh = () => {
      clearTimeout(t);
      t = setTimeout(() => router.refresh(), 300);
    };
    const filter = `project_id=eq.${projectId}`;
    const ch = supabase.channel(`project:${projectId}`);
    for (const table of ["tasks", "reports", "memories", "project_members"]) {
      ch.on("postgres_changes", { event: "*", schema: "public", table, filter }, refresh);
    }
    ch.subscribe();
    return () => {
      clearTimeout(t);
      supabase.removeChannel(ch);
    };
  }, [projectId, router]);
  return null;
}
