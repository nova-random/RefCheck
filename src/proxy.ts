// Runs before every page and API call: without a session "/" shows the landing (/welcome), the app's pages
// send you to /login, the API answers 401, and any other path reaches Next and gets a real 404;
// an access token about to expire is refreshed here, so the page and the database see a valid one.
// Does nothing when accounts aren't configured (local work without Supabase).
import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_ACCESO, COOKIE_REFRESCO, INICIO, cookiesDeSesion, hayCuentas, refrescar, rolDe, rutaPermitida, verificarToken } from "@/lib/auth";

// The witness arrives from an e-mail link and has no account.
// /api/mcp checks its own key (Authorization: Bearer rc_…) instead of the session cookie; the OAuth
// metadata, registration and token endpoints are for MCP clients, which have no session either.
// robots.txt, sitemap.xml, llms.txt, openapi.json and the rest of /.well-known/ are for crawlers and agents.
// The landing and the pages its footer links are for everyone, signed in or not, whatever the role.
const INFORMATIVAS = ["/welcome", "/docs", "/about", "/contact", "/privacy", "/terms"];
const PUBLICAS = [...INFORMATIVAS, "/login", "/robots.txt", "/sitemap.xml", "/llms.txt", "/openapi.json", "/api/auth/", "/witness/", "/api/witness/", "/api/mcp", "/.well-known/", "/api/oauth/register", "/api/oauth/token"];

// The sections of the app: without a session these send you to sign in. Anything not listed here or in
// PUBLICAS is left to Next, which answers 404 when no page matches. Add a new section of the app here.
const SECCIONES = ["/positions", "/candidates", "/candidate-profile", "/check", "/import", "/connect", "/me", "/validations", "/email-test", "/oauth"];
const de = (ruta: string, bases: string[]) => bases.some((b) => ruta === b || ruta.startsWith(`${b}/`));

export async function proxy(request: NextRequest) {
  if (!hayCuentas) return NextResponse.next();
  const { pathname, search } = request.nextUrl;
  const publica = PUBLICAS.some((p) => pathname === p || pathname.startsWith(p));

  const acceso = request.cookies.get(COOKIE_ACCESO)?.value;
  const refresco = request.cookies.get(COOKIE_REFRESCO)?.value;
  // Checked against Supabase's signature: a forged or expired token is no session (and gets refreshed if it can).
  const t = await verificarToken(acceso);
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

  if (!conSesion && pathname === "/") return NextResponse.rewrite(new URL("/welcome", request.url));
  if (!conSesion && !publica) {
    if (pathname.startsWith("/api/"))
      return Response.json({ error: "Sign in to continue." }, { status: 401 });
    if (!de(pathname, SECCIONES)) return NextResponse.next();
    const login = new URL("/login", request.url);
    if (pathname !== "/") login.searchParams.set("next", pathname + search);
    return NextResponse.redirect(login);
  }
  // Each kind of account has its own part of the app: anything else sends them to their start page.
  // The witness page is left alone, signed in or not.
  let salida: NextResponse | null = null;
  if (conSesion && !pathname.startsWith("/api/") && !pathname.startsWith("/witness/") && !de(pathname, INFORMATIVAS)) {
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
