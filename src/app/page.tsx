import { redirect } from "next/navigation";

// Supabase redirect URL тохироогүй үед link Site URL (/) руу ?code=... -тэй ирдэг → callback руу дамжуулна
export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  if (sp.code || sp.token_hash || sp.error_description) {
    redirect(`/auth/callback?${new URLSearchParams(sp as Record<string, string>).toString()}`);
  }
  redirect("/projects");
}
