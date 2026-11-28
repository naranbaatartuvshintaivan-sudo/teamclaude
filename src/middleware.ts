import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          list.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );
  const { data: { user } } = await supabase.auth.getUser();
  const path = request.nextUrl.pathname;
  // /join/<code> landing нь нэвтрээгүй хүнд ч харагдана (accept route өөрөө шалгана)
  const isPublic = path.startsWith("/login") || path.startsWith("/auth") || path.startsWith("/join");
  if (!user && !isPublic) {
    const login = new URL("/login", request.url);
    if (path !== "/" && path !== "/projects") login.searchParams.set("next", path + request.nextUrl.search);
    return NextResponse.redirect(login);
  }
  return response;
}

export const config = {
  // Runner API нь Bearer API key-ээр явна → middleware-ээс хасна
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/runner|.*\\.(?:svg|png|jpg|ico|mjs|ps1)$).*)"],
};
