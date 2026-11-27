import { authenticateRunner, unauthorized } from "@/lib/apikey";

export async function GET(req: Request) {
  const auth = await authenticateRunner(req);
  if (!auth) return unauthorized();
  const { data } = await auth.admin.from("profiles").select("id, nickname, display_name").eq("id", auth.userId).single();
  return Response.json({ profile: data });
}
