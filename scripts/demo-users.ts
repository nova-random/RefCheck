// Creates (or updates) the demo accounts, one per kind of user plus a new candidate, all with DEMO_PASSWORD:
//
//   npm run demo-users
//
// Safe to run again: an account that exists gets its name, role and password set back. The recruiter's
// company is loaded with the sample positions when it has none. Needs SUPABASE_URL,
// SUPABASE_SERVICE_ROLE_KEY, SUPABASE_PUBLISHABLE_KEY and DEMO_PASSWORD (from .env.local or the shell).
// The addresses are on .example domains, so the referee e-mails can never reach them.
import { existsSync, readFileSync } from "node:fs";

function cargarEnvLocal() {
  if (!existsSync(".env.local")) return;
  for (const linea of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(linea);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

type Rol = "recruiter" | "empresa" | "candidato";
interface Cuenta {
  email: string;
  nombre: string;
  /** Company created for the account by the al_registrarse trigger. */
  empresa: string;
  rol: Rol;
  /** The dataset person whose verified CV /me shows. A candidate without one starts on the upload screen (/me/verify). */
  persona?: string;
}

// The company account belongs to Motoria, the company the validations dashboard is built around
// (src/lib/validations.ts), so it shows that company's own numbers. The candidate area always shows
// the demo candidate (src/lib/candidate-area.ts, R010), so the account carries that person's name.
// user@random.com is a candidate with nothing on file: they upload their CV and, if they want, their
// work-life report. The address was asked for by the team; nothing in that flow sends e-mail.
const CUENTAS: Cuenta[] = [
  { email: "pablo.r@derporis.example", nombre: "Pablo R.", empresa: "Derporis", rol: "recruiter" },
  { email: "rrhh@motoria.example", nombre: "HR team", empresa: "Motoria", rol: "empresa" },
  { email: "hector.v@candidato.example", nombre: "Héctor V.", empresa: "Héctor V.", rol: "candidato", persona: "R010" },
  { email: "user@random.com", nombre: "New candidate", empresa: "New candidate", rol: "candidato" },
];

async function main() {
  cargarEnvLocal();
  const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const secreta = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const clave = process.env.DEMO_PASSWORD;
  if (!url || !secreta || !process.env.SUPABASE_PUBLISHABLE_KEY) throw new Error("Missing SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY or SUPABASE_SERVICE_ROLE_KEY.");
  if (!clave || clave.length < 8) throw new Error("Set DEMO_PASSWORD (at least 8 characters).");

  const admin = async (ruta: string, metodo: string, cuerpo?: unknown) => {
    const res = await fetch(`${url}/auth/v1/admin/${ruta}`, {
      method: metodo,
      headers: { apikey: secreta, authorization: `Bearer ${secreta}`, "content-type": "application/json" },
      body: cuerpo ? JSON.stringify(cuerpo) : undefined,
    });
    const d = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return { ok: res.ok, status: res.status, d };
  };

  const { d: lista } = await admin("users?per_page=1000", "GET");
  const existentes = new Map(((lista.users as { id: string; email: string }[] | undefined) ?? []).map((u) => [u.email, u.id]));

  for (const c of CUENTAS) {
    const datos = { password: clave, email_confirm: true, user_metadata: { nombre: c.nombre, empresa: c.empresa, rol: c.rol, persona_id: c.persona ?? null } };
    const id = existentes.get(c.email);
    const r = id ? await admin(`users/${id}`, "PUT", datos) : await admin("users", "POST", { email: c.email, ...datos });
    if (!r.ok) throw new Error(`${c.email}: ${String(r.d.msg ?? r.d.message ?? r.status)}`);
    console.log(`${id ? "Updated" : "Created"} ${c.rol.padEnd(9)} ${c.email}`);
  }

  // The recruiter's company starts with the sample positions. Imported here so the env is loaded first.
  const { conToken, entrar } = await import("../src/lib/auth");
  const { listar, restablecer } = await import("../src/lib/store");
  const { restablecerEmpresa } = await import("../src/lib/company");
  const tokens = await entrar(CUENTAS[0].email, clave);
  const cargadas = await conToken(tokens.access_token, async () => {
    if ((await listar()).length) return false;
    await Promise.all([restablecer(), restablecerEmpresa()]);
    return true;
  });
  console.log(cargadas ? "Loaded the sample positions for Derporis." : "Derporis already has positions: left as they are.");
}

main().catch((e) => {
  console.error((e as Error).message);
  process.exit(1);
});
