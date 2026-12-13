// /docs — how an AI assistant or a developer talks to RefCheck: the MCP endpoint, how it authenticates, its
// tools and a curl session. Public, so agents find it at the usual path. The tool list is lib/agentes.ts.
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Apartado, PaginaTexto, enlaceTexto, lista } from "@/components/Publica";
import { HERRAMIENTAS, MCP, SITIO } from "@/lib/agentes";

export const metadata: Metadata = {
  metadataBase: new URL(SITIO),
  title: "Docs · RefCheck",
  description: "Connect an AI assistant to RefCheck's MCP server: endpoint, authentication, tools and an example request.",
  alternates: { canonical: "/docs" },
};

const Codigo = ({ children }: { children: ReactNode }) => (
  <pre className="font-code overflow-x-auto whitespace-pre rounded-control bg-side px-4 py-3.5 text-[13px] leading-relaxed">{children}</pre>
);
const c = "font-code rounded bg-side px-1.5 py-0.5 text-[13px]";

export default function Docs() {
  const mcp = `${SITIO}${MCP.ruta}`;
  const cabeceras = `  -H "Authorization: Bearer $REFCHECK_KEY" \\
  -H "Content-Type: application/json" \\
  -H "Accept: application/json, text/event-stream" \\`;
  return (
    <PaginaTexto
      titulo="Use RefCheck from an AI assistant."
      entradilla="RefCheck is an MCP server. Any assistant that speaks the Model Context Protocol can read your jobs and candidates, check a CV and add it to a job, with the same data and rules as the app."
    >
      <Apartado titulo="Endpoint">
        <p>One endpoint, over Streamable HTTP. It is stateless: each request stands on its own, no session id needed.</p>
        <Codigo>{mcp}</Codigo>
        <p>
          Agents can also find it from the <a className={enlaceTexto} href="/.well-known/mcp/server-card.json">MCP server card</a> and{" "}
          <a className={enlaceTexto} href="/llms.txt">llms.txt</a>. The API is described in <a className={enlaceTexto} href="/openapi.json">openapi.json</a>.
        </p>
      </Apartado>

      <Apartado titulo="Authentication">
        <p>Every request carries a bearer token. There are two ways to get one.</p>
        <ul className={lista}>
          <li>
            <strong className="font-semibold">OAuth, for assistants that support it</strong> (Claude, ChatGPT, Cursor, VS Code). A request without a token answers{" "}
            <code className={c}>401</code> with a <code className={c}>WWW-Authenticate</code> header that points to{" "}
            {/* A JSON file, not a page: a plain link, so the browser just opens it. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a className={enlaceTexto} href="/.well-known/oauth-protected-resource">/.well-known/oauth-protected-resource</a>. From there the assistant registers itself,
            sends the recruiter to sign in, and gets its token: OAuth 2.1 with PKCE and dynamic client registration.
          </li>
          <li>
            <strong className="font-semibold">A personal key, for everything else.</strong> Signed in, open <Link className={enlaceTexto} href="/connect">Connect AI</Link>{" "}
            and create a key. It starts with <code className={c}>rc_</code> and is shown once.
          </li>
        </ul>
        <p>
          Either way the requests run as that recruiter: they see their own company&apos;s jobs and candidates and nothing else. Keys and connected assistants are listed in
          Connect AI, and each one can be revoked there.
        </p>
      </Apartado>

      <Apartado titulo="Tools">
        {HERRAMIENTAS.map((g) => (
          <div key={g.grupo} className="flex flex-col gap-2">
            <h3 className="text-[15px] font-semibold">{g.grupo}</h3>
            <ul className={lista}>
              {g.tools.map((t) => (
                <li key={t.nombre}>
                  <code className={c}>{t.nombre}</code> {t.que}
                </li>
              ))}
            </ul>
          </div>
        ))}
        <p>Nothing can be deleted or sent from the MCP server. Replies are short text with links back to the app.</p>
      </Apartado>

      <Apartado titulo="Example requests">
        <p>Open the connection and see what the server offers:</p>
        <Codigo>{`curl ${mcp} \\
${cabeceras}
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"curl","version":"1.0"}}}'`}</Codigo>
        <p>List the tools, then call one:</p>
        <Codigo>{`curl ${mcp} \\
${cabeceras}
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/list"}'

curl ${mcp} \\
${cabeceras}
  -d '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"get_overview","arguments":{}}}'`}</Codigo>
      </Apartado>

      <Apartado titulo="Errors">
        <ul className={lista}>
          <li>
            <code className={c}>401</code> No token, or the key was revoked. Sign in again or create a new key.
          </li>
          <li>
            <code className={c}>502</code> The session for the key couldn&apos;t be opened. Try again in a moment.
          </li>
          <li>
            <code className={c}>503</code> This RefCheck has no accounts configured (a local copy without a database).
          </li>
        </ul>
        <p>Errors come back as JSON-RPC errors with a message that says what to do.</p>
      </Apartado>
    </PaginaTexto>
  );
}
