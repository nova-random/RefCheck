// Accounts and sessions with Supabase Auth, over its REST API (no client library).
// The session lives in two httpOnly cookies: the access token (a JWT the database checks on every
// query, so RLS keeps each company's rows apart) and the refresh token. src/proxy.ts refreshes the
// access token before it runs out and sends anyone without a session to /login.
// Only active when Supabase is configured (SUPABASE_URL + keys); without it the app has no accounts.
import { AsyncLocalStorage } from "node:async_hooks";
import { createRemoteJWKSet, jwtVerify } from "jose";

const URL_SB = process.env.SUPABASE_URL?.replace(/\/$/, "");
const PUBLICA = process.env.SUPABASE_PUBLISHABLE_KEY;
const SECRETA = process.env.SUPABASE_SERVICE_ROLE_KEY;

export const hayCuentas = Boolean(URL_SB && PUBLICA && SECRETA);

export const COOKIE_ACCESO = "fc-acceso";
export const COOKIE_REFRESCO = "fc-refresco";

/** The demo recruiter's company: what the app shows when it runs without accounts. The demo accounts come from `npm run demo-users`. */
export const DEMO = { empresa: "Derporis" };

// —— three kinds of user, each with its own part of the app ——
// recruiter: positions and CV checks · empresa: the anonymous validations dashboard · candidato: their CV and the job board.
// The role is the account's `user_metadata.rol` (inside the JWT); accounts without one are recruiters.
export type Rol = "recruiter" | "empresa" | "candidato";
export const INICIO: Record<Rol, string> = { recruiter: "/", empresa: "/validations", candidato: "/me" };
export const esRol = (x: unknown): x is Rol => x === "recruiter" || x === "empresa" || x === "candidato";

/** The role of a session: what the account says, else recruiter. */
export function rolDe(token: string | undefined): Rol {
  return leerToken(token)?.rol ?? "recruiter";
}

/** Whether a page belongs to that role's part of the app. */
export function rutaPermitida(rol: Rol, ruta: string): boolean {
  const de = (base: string) => ruta === base || ruta.startsWith(`${base}/`);
  if (rol === "candidato") return de("/me");
  if (rol === "empresa") return de("/validations");
  return !de("/me") && !de("/validations");
}

/**
 * The dataset person a candidate account shows in /me (`user_metadata.persona_id`, set by `npm run demo-users`).
 * A candidate without one has no CV on file yet and starts on the upload screen. Without accounts it is the demo one.
 */
export async function miPersona(): Promise<string | null | undefined> {
  if (!hayCuentas) return undefined;
  const { cookies } = await import("next/headers");
  return leerToken((await cookies()).get(COOKIE_ACCESO)?.value)?.persona ?? null;
}

/** The signed-in user's role, for server components. */
export async function miRol(): Promise<Rol> {
  const { cookies } = await import("next/headers");
  const jar = await cookies();
  return rolDe(jar.get(COOKIE_ACCESO)?.value);
}

export interface Tokens {
  access_token: string;
  refresh_token: string;
  expires_in: number;
}

export class ErrorAuth extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

async function auth<T>(ruta: string, cuerpo: unknown, clave = PUBLICA!): Promise<T> {
  const res = await fetch(`${URL_SB}/auth/v1/${ruta}`, {
    method: "POST",
    headers: { apikey: clave, "Content-Type": "application/json" },
    body: JSON.stringify(cuerpo),
    cache: "no-store",
  });
  const d = (await res.json().catch(() => ({}))) as { msg?: string; message?: string; error_description?: string; error_code?: string };
  if (!res.ok) {
    const codigo = d.error_code ?? "";
    if (codigo === "invalid_credentials") throw new ErrorAuth("That email and password don't match.", 401);
    if (codigo === "email_exists" || codigo === "user_already_exists") throw new ErrorAuth("There's already an account with that email. Sign in instead.", 409);
    if (codigo === "weak_password") throw new ErrorAuth("Use a longer password: at least 8 characters.", 400);
    throw new ErrorAuth(d.msg ?? d.message ?? d.error_description ?? `Sign-in error (${res.status}).`, res.status);
  }
  return d as T;
}

export function entrar(email: string, clave: string): Promise<Tokens> {
  return auth<Tokens>("token?grant_type=password", { email, password: clave });
}

export function refrescar(refresh_token: string): Promise<Tokens> {
  return auth<Tokens>("token?grant_type=refresh_token", { refresh_token });
}

/**
 * Creates the account, already confirmed, and with it a new company (database trigger
 * al_registrarse) of which this person is the first member. Then signs in.
 */
export async function registrar(d: { nombre: string; empresa: string; email: string; clave: string }): Promise<Tokens> {
  if (d.clave.length < 8) throw new ErrorAuth("Use a longer password: at least 8 characters.");
  await auth(
    "admin/users",
    { email: d.email, password: d.clave, email_confirm: true, user_metadata: { nombre: d.nombre, empresa: d.empresa } },
    SECRETA!,
  );
  return entrar(d.email, d.clave);
}

// Supabase signs access tokens with an asymmetric key and publishes the public half. jose caches the key set
// and fetches it again only when a token names a key it doesn't know.
const CLAVES_SB = URL_SB ? createRemoteJWKSet(new URL(`${URL_SB}/auth/v1/.well-known/jwks.json`)) : null;

/**
 * Whether the access token is a real, unexpired session: Supabase's signature and issuer, checked here.
 * src/proxy.ts relies on it, so a made-up cookie never counts as signed in. Any failure, including not
 * reaching the key set, counts as no session.
 */
export async function verificarToken(token: string | undefined): Promise<ReturnType<typeof leerToken>> {
  if (!token || !CLAVES_SB) return null;
  try {
    await jwtVerify(token, CLAVES_SB, { issuer: `${URL_SB}/auth/v1` });
    return leerToken(token);
  } catch {
    return null;
  }
}

/** What the JWT says about who is signed in, without checking it: only for a token src/proxy.ts already verified. */
export function leerToken(token: string | undefined): { sub: string; email: string; exp: number; rol: Rol | null; persona: string | null } | null {
  if (!token) return null;
  try {
    const cuerpo = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
    const meta = cuerpo.user_metadata ?? {};
    return typeof cuerpo.sub === "string"
      ? { sub: cuerpo.sub, email: cuerpo.email ?? "", exp: cuerpo.exp ?? 0, rol: esRol(meta.rol) ? meta.rol : null, persona: typeof meta.persona_id === "string" ? meta.persona_id : null }
      : null;
  } catch {
    return null;
  }
}

/** Cookie settings for a new session. */
export function cookiesDeSesion(t: Tokens) {
  const base = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/" };
  return [
    { name: COOKIE_ACCESO, value: t.access_token, ...base, maxAge: t.expires_in },
    { name: COOKIE_REFRESCO, value: t.refresh_token, ...base, maxAge: 60 * 60 * 24 * 30 },
  ];
}

// —— the token used for database calls in this request ——

const tokenForzado = new AsyncLocalStorage<string>();

/** Runs `fn` with this access token, for work done right after signing in (cookies not sent back yet). */
export function conToken<T>(token: string, fn: () => Promise<T>): Promise<T> {
  return tokenForzado.run(token, fn);
}

/** The signed-in user's access token for this request, or null. */
export async function tokenActual(): Promise<string | null> {
  const forzado = tokenForzado.getStore();
  if (forzado) return forzado;
  const { cookies } = await import("next/headers");
  return (await cookies()).get(COOKIE_ACCESO)?.value ?? null;
}

export function cabecerasBd(token: string) {
  return { apikey: PUBLICA!, Authorization: `Bearer ${token}` };
}

export const urlBd = () => URL_SB!;

/** Who is signed in and their company, for the header. */
export async function quienSoy(): Promise<{ nombre: string; email: string; empresa: string } | null> {
  const token = await tokenActual();
  const t = leerToken(token ?? undefined);
  if (!token || !t) return null;
  const res = await fetch(`${URL_SB}/rest/v1/members?select=nombre,companies(nombre)&user_id=eq.${t.sub}`, {
    headers: cabecerasBd(token),
    cache: "no-store",
  });
  if (!res.ok) return null;
  const [m] = (await res.json()) as { nombre: string; companies: { nombre: string } | null }[];
  if (!m) return null;
  return { nombre: m.nombre || t.email, email: t.email, empresa: m.companies?.nombre ?? "" };
}
