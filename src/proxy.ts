// Runs before every page and API call: without a session you go to /login (pages) or get a 401 (API);
// an access token about to expire is refreshed here, so the page and the database see a valid one.
// Does nothing when accounts aren't configured (local work without Supabase).
import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_ACCESO, COOKIE_REFRESCO, INICIO, cookiesDeSesion, hayCuentas, leerToken, refrescar, rolDe, rutaPermitida } from "@/lib/auth";

// The witness arrives from an e-mail link and has no account.
// /api/mcp checks its own key (Authorization: Bearer fc_…) instead of the session cookie; the OAuth
// metadata, registration and token endpoints are for MCP clients, which have no session either.
// robots.txt, sitemap.xml, llms.txt and the rest of /.well-known/ are for crawlers and agents.
const PUBLICAS = ["/login", "/robots.txt", "/sitemap.xml", "/llms.txt", "/api/auth/", "/witness/", "/api/witness/", "/api/mcp", "/.well-known/", "/api/oauth/register", "/api/oauth/token"];

export async function proxy(request: NextRequest) {
  if (!hayCuentas) return NextResponse.next();
  const { pathname, search } = request.nextUrl;
  const publica = PUBLICAS.some((p) => pathname === p || pathname.startsWith(p));

  const acceso = request.cookies.get(COOKIE_ACCESO)?.value;
  const refresco = request.cookies.get(COOKIE_REFRESCO)?.value;
  const t = leerToken(acceso);
  const vigente = t && t.exp * 1000 > Date.now() + 60_000;

  let nuevas: ReturnType<typeof cookiesDeSesion> | null = null;
  if (!vigente && refresco) {
    try {
      nuevas = cookiesDeSesion(await refrescar(refresco));
    } catch {
      nuevas = null; // refresh token no longer valid: treated as signed out
    }
  }
  const conSesion = Boolean(vigente || nuevas);

  if (!conSesion && !publica) {
    if (pathname.startsWith("/api/"))
      return Response.json({ error: "Sign in to continue." }, { status: 401 });
    const login = new URL("/login", request.url);
    if (pathname !== "/") login.searchParams.set("next", pathname + search);
    return NextResponse.redirect(login);
  }
  // Each kind of account has its own part of the app: anything else sends them to their start page.
  // The witness page is left alone, signed in or not.
  let salida: NextResponse | null = null;
  if (conSesion && !pathname.startsWith("/api/") && !pathname.startsWith("/witness/")) {
    const rol = rolDe(nuevas?.find((c) => c.name === COOKIE_ACCESO)?.value ?? acceso);
    if (pathname === "/login" || !rutaPermitida(rol, pathname)) salida = NextResponse.redirect(new URL(INICIO[rol], request.url));
  }
  if (salida) {
    for (const c of nuevas ?? []) salida.cookies.set(c);
    return salida;
  }

  if (!nuevas) return NextResponse.next();
  // Hand the refreshed token to this request and to the browser.
  for (const c of nuevas) request.cookies.set(c.name, c.value);
  const res = NextResponse.next({ request: { headers: request.headers } });
  for (const c of nuevas) res.cookies.set(c);
  return res;
}

export const config = {
  // Everything except Next's own files and static assets.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|pdf)$).*)"],
};
