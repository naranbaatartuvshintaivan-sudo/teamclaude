import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Sidebar } from "@/components/Sidebar";
import { ensureProfile } from "@/lib/profile";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  // Google-ээр анх орж ирсэн бол профайлыг автоматаар үүсгэнэ (form бөглөхгүй)
  const profile = await ensureProfile(supabase, user);
  if (!profile) redirect("/onboarding");
  const { data: projects } = await supabase.from("projects").select("id, name, status").order("created_at", { ascending: false }).limit(30);

  return (
    <div className="flex h-dvh">
      <Sidebar profile={profile} projects={projects ?? []} />
      <main className="min-w-0 flex-1 overflow-y-auto">{children}</main>
    </div>
  );
}
