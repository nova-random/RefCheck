"use client";
// Connect AI: personal keys for the Fast check MCP server (/api/mcp), and how to add it to any MCP client
// (Claude, Cursor, VS Code, Gemini CLI, Codex…). A key is shown once, when it is created; after that only its
// first characters.
import { useEffect, useState, useSyncExternalStore } from "react";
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

interface Cliente {
  id: string;
  nombre: string;
  /** Where the snippet goes. */
  donde: string;
  config: (url: string, clave: string) => string;
}

const json = (x: unknown) => JSON.stringify(x, null, 2);
const cabecera = (clave: string) => ({ Authorization: `Bearer ${clave}` });

// Every client gets the same server: an HTTP address and the key in an Authorization header.
const CLIENTES: Cliente[] = [
  {
    id: "claude-code",
    nombre: "Claude Code",
    donde: "Run this in a terminal",
    config: (url, clave) => `claude mcp add --transport http fast-check ${url} --header "Authorization: Bearer ${clave}"`,
  },
  {
    id: "cursor",
    nombre: "Cursor",
    donde: "Add to ~/.cursor/mcp.json",
    config: (url, clave) => json({ mcpServers: { "fast-check": { url, headers: cabecera(clave) } } }),
  },
  {
    id: "vscode",
    nombre: "VS Code (Copilot)",
    donde: "Add to .vscode/mcp.json in your workspace",
    config: (url, clave) => json({ servers: { "fast-check": { type: "http", url, headers: cabecera(clave) } } }),
  },
  {
    id: "gemini",
    nombre: "Gemini CLI",
    donde: "Add to ~/.gemini/settings.json",
    config: (url, clave) => json({ mcpServers: { "fast-check": { httpUrl: url, headers: cabecera(clave) } } }),
  },
  {
    id: "codex",
    nombre: "Codex CLI",
    donde: "Add to ~/.codex/config.toml, and set the variable in your shell",
    config: (url, clave) => `[mcp_servers.fast-check]\nurl = "${url}"\nbearer_token_env_var = "FAST_CHECK_KEY"\n\n# in your shell:\nexport FAST_CHECK_KEY=${clave}`,
  },
  {
    id: "stdio",
    nombre: "Claude Desktop and other apps",
    donde: "For apps that only run local servers: add to their MCP config (claude_desktop_config.json for Claude Desktop), then restart the app",
    config: (url, clave) =>
      json({
        mcpServers: {
          "fast-check": { command: "npx", args: ["-y", "mcp-remote", url, "--header", "Authorization:${AUTH_HEADER}"], env: { AUTH_HEADER: `Bearer ${clave}` } },
        },
      }),
  },
  {
    id: "otro",
    nombre: "Any other client",
    donde: "Any MCP client that speaks Streamable HTTP: give it this address and header",
    config: (url, clave) => `URL      ${url}\nHeader   Authorization: Bearer ${clave}`,
  },
];

const PREGUNTAS = [
  "Which candidates should I validate first this week, and why?",
  "Walk me through Rafael's CV: what do the records contradict, and who could confirm it?",
  "Write interview questions for the backend candidates based on what the check flagged.",
  "Check this CV before I add it: …",
];

function Copiable({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[13px] font-semibold text-muted">{etiqueta}</span>
        <button
          type="button"
          className={btn2}
          onClick={async () => {
            await navigator.clipboard.writeText(valor);
            setCopiado(true);
            setTimeout(() => setCopiado(false), 1600);
          }}
        >
          {copiado ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className={`${num} overflow-x-auto whitespace-pre-wrap break-all rounded-control border border-rule bg-paper p-3 text-[13px] leading-relaxed text-ink`}>{valor}</pre>
    </div>
  );
}

export default function Connect() {
  const [claves, setClaves] = useState<Clave[] | null>(null);
  const [cliente, setCliente] = useState(CLIENTES[0]);
  const [nombre, setNombre] = useState(CLIENTES[0].nombre);
  const [nueva, setNueva] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // This site's address, known only in the browser.
  const origen = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => "",
  );

  useEffect(() => {
    api<{ claves: Clave[] }>("/api/connect")
      .then((d) => setClaves(d.claves))
      .catch((e: Error) => setError(e.message));
  }, []);

  async function crear() {
    setOcupado(true);
    setError(null);
    try {
      const d = await api<{ clave: string; fila: Clave }>("/api/connect", { method: "POST", json: { nombre } });
      setNueva(d.clave);
      setClaves((cs) => [d.fila, ...(cs ?? [])]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  async function revocar(c: Clave) {
    if (!confirm(`Revoke "${c.nombre}" (${c.prefijo})? Anything using it stops working at once.`)) return;
    try {
      await api(`/api/connect?id=${c.id}`, { method: "DELETE" });
      setClaves((cs) => (cs ?? []).filter((x) => x.id !== c.id));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const url = `${origen}/api/mcp`;
  const clave = nueva ?? "fc_YOUR_KEY";
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-7 px-7 pb-16 pt-8 max-[699px]:px-4">
      <header className="flex flex-col gap-2">
        <h1 className={`${tTitulo} flex items-center gap-3`}>
          <LogoMcp size={30} grosor={13} />
          Connect AI
        </h1>
        <p className="max-w-[70ch] text-sm leading-relaxed text-muted">
          Ask your AI assistant about your jobs and candidates in your own words: who to validate first, what a CV&apos;s records contradict, who
          could confirm a job. Fast check is an MCP server, so it works with any assistant that supports the Model Context Protocol. It gets
          your access and nothing more: only your company&apos;s data, and it can&apos;t change anything.
        </p>
      </header>

      {error && <Aviso>{error}</Aviso>}

      <section aria-labelledby="clave" className={`${tarjeta} flex flex-col gap-4 p-5`}>
        <h2 id="clave" className={tSeccion}>
          1. Create a key
        </h2>
        {nueva ? (
          <>
            <Copiable etiqueta="Your new key. Copy it now: it won't be shown again." valor={nueva} />
            <button type="button" className={`${btn2} self-start`} onClick={() => setNueva(null)}>
              Done, I&apos;ve copied it
            </button>
          </>
        ) : (
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex min-w-60 flex-1 flex-col gap-1.5">
              <span className="text-[13px] font-semibold">Where you&apos;ll use it</span>
              <input value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={60} className={campo} />
            </label>
            <button type="button" className={btn1} onClick={crear} disabled={ocupado || !nombre.trim()}>
              {ocupado ? "Creating…" : "Create key"}
            </button>
          </div>
        )}
      </section>

      <section aria-labelledby="anadir" className={`${tarjeta} flex flex-col gap-5 p-5`}>
        <div className="flex flex-col gap-1">
          <h2 id="anadir" className={tSeccion}>
            2. Add Fast check to your assistant
          </h2>
          <p className={tMeta}>{nueva ? "Your key is already in the setup below." : "Create a key first; it goes where it says fc_YOUR_KEY."}</p>
        </div>
        <div role="group" aria-label="Your assistant" className="flex flex-wrap gap-2">
          {CLIENTES.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={cliente.id === c.id}
              onClick={() => {
                setCliente(c);
                if (!nueva) setNombre(c.nombre);
              }}
              className={`min-h-11 rounded-control border px-3 text-sm font-semibold transition-colors duration-[120ms] ${
                cliente.id === c.id ? "border-accent bg-accent-tint text-accent" : "border-rule bg-surface text-ink hover:bg-none-tint"
              }`}
            >
              {c.nombre}
            </button>
          ))}
        </div>
        <Copiable etiqueta={cliente.donde} valor={cliente.config(url, clave)} />
        <p className={tMeta}>
          Web apps that only take connectors with a sign-in page (ChatGPT, Claude.ai) need OAuth, which this server doesn&apos;t offer yet.
        </p>
        <p className={tMeta}>
          Server address: <span className={`${num} text-ink`}>{url}</span>
        </p>
      </section>

      <section aria-labelledby="preguntar" className="flex flex-col gap-3">
        <h2 id="preguntar" className={tSeccion}>
          3. Ask
        </h2>
        <ul className="flex flex-col">
          {PREGUNTAS.map((p) => (
            <li key={p} className="border-b border-rule py-3 text-sm last:border-0">
              &ldquo;{p}&rdquo;
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="claves" className="flex flex-col gap-3">
        <h2 id="claves" className={tSeccion}>
          Your keys
        </h2>
        {!claves ? (
          <p className={tMeta}>Loading…</p>
        ) : claves.length === 0 ? (
          <p className={tMeta}>No keys yet. A key only works for you: each teammate creates their own.</p>
        ) : (
          <ul className={`${tarjeta} flex flex-col`}>
            {claves.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-rule px-5 py-3.5 last:border-0">
                <span className="flex flex-col gap-0.5">
                  <span className={tFila}>{c.nombre}</span>
                  <span className={tMeta}>
                    <span className={num}>{c.prefijo}</span> · created {fecha.format(new Date(c.creada))} ·{" "}
                    {c.usada ? `last used ${fecha.format(new Date(c.usada))}` : "never used"}
                  </span>
                </span>
                <button type="button" className={btn2} onClick={() => revocar(c)}>
                  Revoke
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
