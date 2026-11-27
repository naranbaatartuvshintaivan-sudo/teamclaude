import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ProfileForm } from "@/components/ProfileForm";
import { Logo } from "@/components/Logo";

export default async function Onboarding() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
  return (
    <main className="mx-auto max-w-xl px-4 py-16">
      <Logo className="size-8" />
      <h1 className="mt-4 font-serif text-3xl">Профайлаа үүсгэе</h1>
      <p className="mt-1 mb-8 text-sm text-muted">CEO agent таныг nickname, чадвар, AI tool-оор нь таньж ажил хуваарилна.</p>
      <ProfileForm profile={profile} />
    </main>
  );
}
