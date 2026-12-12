"use client";
// Connect AI: add Fast check's MCP server (/api/mcp) to any AI assistant. Assistants sign in with OAuth, so
// the recruiter never handles a key: one click for Cursor and VS Code, one pasted address for the rest. The
// assistants connected so far are listed here, each one can be disconnected. Keys stay as a fallback for
// clients without OAuth, hidden under "Use a key instead".
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { LogoMcp } from "@/components/LogoMcp";
import { Aviso, btn1, btn2, campo, num, tarjeta, tFila, tMeta, tSeccion, tTitulo } from "@/components/ui";
import { api } from "@/lib/client";

interface Clave {
  id: string;
  nombre: string;
  prefijo: string;
  creada: string;
  usada: string | null;
}

const fecha = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

const PREGUNTAS = [
  "Which candidates should I validate first this week, and why?",
  "Walk me through Rafael's CV: what do the records contradict, and who could confirm it?",
  "Write interview questions for the backend candidates based on what the check flagged.",
  "Here are 4 CVs: which jobs do they fit? Add them and tell me who to validate first.",
];

// —— one-click links ——

const enlaceCursor = (url: string) =>
  `cursor://anysphere.cursor-deeplink/mcp/install?name=fast-check&config=${encodeURIComponent(btoa(JSON.stringify({ url })))}`;
const enlaceVsCode = (url: string) => `vscode:mcp/install?${encodeURIComponent(JSON.stringify({ name: "fast-check", type: "http", url }))}`;

function BotonCopiar({ valor, texto = "Copy address", principal }: { valor: string; texto?: string; principal?: boolean }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <button
      type="button"
      className={principal ? btn1 : btn2}
      onClick={async () => {
        await navigator.clipboard.writeText(valor);
        setCopiado(true);
        setTimeout(() => setCopiado(false), 1600);
      }}
    >
      {copiado ? "Copied" : texto}
    </button>
  );
}

function Asistente({ nombre, paso, children }: { nombre: string; paso: ReactNode; children: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-rule px-5 py-4 last:border-0">
      <span className="flex min-w-0 flex-1 basis-64 flex-col gap-0.5">
        <span className={tFila}>{nombre}</span>
        <span className={tMeta}>{paso}</span>
      </span>
      <span className="flex shrink-0 flex-wrap gap-2">{children}</span>
    </li>
  );
}

// —— the fallback: a key in an Authorization header ——

const json = (x: unknown) => JSON.stringify(x, null, 2);
const cabecera = (clave: string) => ({ Authorization: `Bearer ${clave}` });
const CON_CLAVE: { id: string; nombre: string; donde: string; config: (url: string, clave: string) => string }[] = [
  {
    id: "claude-code",
    nombre: "Claude Code",
    donde: "Run this in a terminal",
    config: (url, clave) => `claude mcp add --transport http fast-check ${url} --header "Authorization: Bearer ${clave}"`,
  },
  { id: "cursor", nombre: "Cursor", donde: "Add to ~/.cursor/mcp.json", config: (url, clave) => json({ mcpServers: { "fast-check": { url, headers: cabecera(clave) } } }) },
  {
    id: "vscode",
    nombre: "VS Code",
    donde: "Add to .vscode/mcp.json",
    config: (url, clave) => json({ servers: { "fast-check": { type: "http", url, headers: cabecera(clave) } } }),
  },
  {
    id: "gemini",
    nombre: "Gemini CLI",
    donde: "Add to ~/.gemini/settings.json",
    config: (url, clave) => json({ mcpServers: { "fast-check": { httpUrl: url, headers: cabecera(clave) } } }),
  },
  {
    id: "stdio",
    nombre: "Apps with local servers only",
    donde: "Add to the app's MCP config (claude_desktop_config.json for Claude Desktop), then restart it",
    config: (url, clave) =>
      json({
        mcpServers: {
          "fast-check": { command: "npx", args: ["-y", "mcp-remote", url, "--header", "Authorization:${AUTH_HEADER}"], env: { AUTH_HEADER: `Bearer ${clave}` } },
        },
      }),
  },
  { id: "otro", nombre: "Other", donde: "Address and header", config: (url, clave) => `URL      ${url}\nHeader   Authorization: Bearer ${clave}` },
];

function ConClave({ url, alCrear }: { url: string; alCrear: (c: Clave) => void }) {
  const [cliente, setCliente] = useState(CON_CLAVE[0]);
  const [nueva, setNueva] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nombre, setNombre] = useState("My assistant");

  async function crear() {
    setOcupado(true);
    setError(null);
    try {
      const d = await api<{ clave: string; fila: Clave }>("/api/connect", { method: "POST", json: { nombre } });
      setNueva(d.clave);
      alCrear(d.fila);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="flex flex-col gap-4 px-5 pb-5">
      <p className="max-w-[70ch] text-sm text-muted">
        For assistants that can&apos;t sign in by themselves. The key works like your password for Fast check&apos;s data: keep it private, and
        disconnect it below if you stop using it.
      </p>
      {error && <Aviso>{error}</Aviso>}
      {nueva ? (
        <div className="flex flex-col gap-2">
          <p className="text-[13px] font-semibold text-muted">Your key. Copy it now: it won&apos;t be shown again.</p>
          <pre className={`${num} whitespace-pre-wrap break-all rounded-control border border-rule bg-paper p-3 text-[13px] text-ink`}>{nueva}</pre>
          <span className="flex gap-2">
            <BotonCopiar valor={nueva} texto="Copy key" />
            <button type="button" className={btn2} onClick={() => setNueva(null)}>
              Done
            </button>
          </span>
        </div>
      ) : (
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex min-w-56 flex-1 flex-col gap-1.5">
            <span className="text-[13px] font-semibold">Name it</span>
            <input value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={60} className={campo} />
          </label>
          <button type="button" className={btn2} onClick={crear} disabled={ocupado || !nombre.trim()}>
            {ocupado ? "Creating…" : "Create key"}
          </button>
        </div>
      )}
      <div role="group" aria-label="Assistant" className="flex flex-wrap gap-2">
        {CON_CLAVE.map((c) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={cliente.id === c.id}
            onClick={() => setCliente(c)}
            className={`min-h-11 rounded-control border px-3 text-sm font-semibold transition-colors duration-[120ms] ${
              cliente.id === c.id ? "border-accent bg-accent-tint text-accent" : "border-rule bg-surface text-ink hover:bg-none-tint"
            }`}
          >
            {c.nombre}
          </button>
        ))}
      </div>
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[13px] font-semibold text-muted">{cliente.donde}</span>
          <BotonCopiar valor={cliente.config(url, nueva ?? "fc_YOUR_KEY")} texto="Copy" />
        </div>
        <pre className={`${num} overflow-x-auto whitespace-pre-wrap break-all rounded-control border border-rule bg-paper p-3 text-[13px] leading-relaxed text-ink`}>
          {cliente.config(url, nueva ?? "fc_YOUR_KEY")}
        </pre>
      </div>
    </div>
  );
}

export default function Connect() {
  const [claves, setClaves] = useState<Clave[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  // This site's address, known only in the browser.
  const origen = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => "",
  );
  const url = `${origen}/api/mcp`;

  useEffect(() => {
    api<{ claves: Clave[] }>("/api/connect")
      .then((d) => setClaves(d.claves))
      .catch((e: Error) => setError(e.message));
  }, []);

  async function desconectar(c: Clave) {
    if (!confirm(`Disconnect ${c.nombre}? It stops seeing your Fast check data at once.`)) return;
    try {
      await api(`/api/connect?id=${c.id}`, { method: "DELETE" });
      setClaves((cs) => (cs ?? []).filter((x) => x.id !== c.id));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-7 px-7 pb-16 pt-8 max-[699px]:px-4">
      <header className="flex flex-col gap-2">
        <h1 className={`${tTitulo} flex items-center gap-3`}>
          <LogoMcp size={30} grosor={13} />
          Connect AI
        </h1>
        <p className="max-w-[70ch] text-sm leading-relaxed text-muted">
          Ask your AI assistant about your jobs and candidates in your own words. Fast check works with any assistant that supports MCP: add
          it below, sign in to Fast check when the assistant asks, and that&apos;s it. It only sees your company&apos;s data, and it can&apos;t delete
          or send anything.
        </p>
      </header>

      {error && <Aviso>{error}</Aviso>}

      <section aria-labelledby="anadir" className="flex flex-col gap-3">
        <h2 id="anadir" className={tSeccion}>
          Add Fast check to your assistant
        </h2>
        <ul className={`${tarjeta} flex flex-col`}>
          <Asistente nombre="Cursor" paso="Opens Cursor and adds Fast check. Sign in when Cursor asks.">
            <a href={enlaceCursor(url)} className={btn1}>
              Add to Cursor
            </a>
          </Asistente>
          <Asistente nombre="VS Code" paso="Opens VS Code and adds Fast check for Copilot. Sign in when it asks.">
            <a href={enlaceVsCode(url)} className={btn1}>
              Add to VS Code
            </a>
          </Asistente>
          <Asistente nombre="Claude" paso="In Claude, open Settings → Connectors → Add custom connector and paste the address.">
            <BotonCopiar valor={url} />
          </Asistente>
          <Asistente nombre="ChatGPT" paso="In ChatGPT's connector settings (developer mode), create a connector and paste the address.">
            <BotonCopiar valor={url} />
          </Asistente>
          <Asistente nombre="Claude Code" paso="Run the command in a terminal, then type /mcp in Claude Code to sign in.">
            <BotonCopiar valor={`claude mcp add --transport http fast-check ${url}`} texto="Copy command" />
          </Asistente>
          <Asistente nombre="Any other assistant" paso="Add an MCP server with this address. It asks you to sign in.">
            <BotonCopiar valor={url} />
          </Asistente>
        </ul>
        <p className={tMeta}>
          Address: <span className={`${num} text-ink`}>{url}</span>
        </p>
      </section>

      <section aria-labelledby="conectados" className="flex flex-col gap-3">
        <h2 id="conectados" className={tSeccion}>
          Connected assistants
        </h2>
        {!claves ? (
          <p className={tMeta}>Loading…</p>
        ) : claves.length === 0 ? (
          <p className={tMeta}>None yet. Once you sign in from an assistant, it shows up here.</p>
        ) : (
          <ul className={`${tarjeta} flex flex-col`}>
            {claves.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-rule px-5 py-3.5 last:border-0">
                <span className="flex flex-col gap-0.5">
                  <span className={tFila}>{c.nombre}</span>
                  <span className={tMeta}>
                    Connected {fecha.format(new Date(c.creada))} · {c.usada ? `last used ${fecha.format(new Date(c.usada))}` : "not used yet"}
                  </span>
                </span>
                <button type="button" className={btn2} onClick={() => desconectar(c)}>
                  Disconnect
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="preguntar" className="flex flex-col gap-3">
        <h2 id="preguntar" className={tSeccion}>
          Then ask
        </h2>
        <ul className="flex flex-col">
          {PREGUNTAS.map((p) => (
            <li key={p} className="border-b border-rule py-3 text-sm last:border-0">
              &ldquo;{p}&rdquo;
            </li>
          ))}
        </ul>
      </section>

      <details className={`${tarjeta} group`}>
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-5 text-sm font-semibold">
          Use a key instead
          <svg aria-hidden width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="text-muted transition-transform duration-150 group-open:rotate-180">
            <path d="m4 6 4 4 4-4" />
          </svg>
        </summary>
        <ConClave url={url} alCrear={(c) => setClaves((cs) => [c, ...(cs ?? [])])} />
      </details>
    </main>
  );
}
