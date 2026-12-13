// /contact — how to reach the team behind RefCheck, by subject.
import type { Metadata } from "next";
import Link from "next/link";
import { Apartado, PaginaTexto, enlaceTexto } from "@/components/Publica";
import { SITIO } from "@/lib/agentes";

export const metadata: Metadata = {
  metadataBase: new URL(SITIO),
  title: "Contact · RefCheck",
  description: "How to reach the RefCheck team: product questions, data requests and security reports.",
  alternates: { canonical: "/contact" },
};

const REPO = "https://github.com/nova-random/random";

export default function Contact() {
  return (
    <PaginaTexto
      titulo="Talk to the team behind RefCheck."
      entradilla="RefCheck is built by a small team. Pick the subject below so your message reaches the right place, and we will answer as soon as we can."
    >
      <Apartado titulo="Questions about the product">
        <p>
          If you use RefCheck and something does not work as you expect, or you want to try it with your own jobs, open an issue in the{" "}
          <a className={enlaceTexto} href={`${REPO}/issues`}>
            project&apos;s repository
          </a>
          . Say what you did, what you expected and what happened instead; a screenshot helps.
        </p>
      </Apartado>
      <Apartado titulo="Your data">
        <p>
          If a CV of yours was checked in RefCheck, or you answered as a referee, and you want to see, correct or delete that data, write to us through the same
          repository and say which company or job it was for. We answer data requests within 30 days. The <Link className={enlaceTexto} href="/privacy">privacy policy</Link>{" "}
          explains what we keep and why.
        </p>
      </Apartado>
      <Apartado titulo="Security">
        <p>
          To report a vulnerability, use a{" "}
          <a className={enlaceTexto} href={`${REPO}/security/advisories/new`}>
            private security advisory
          </a>{" "}
          instead of a public issue, so it is not visible before it is fixed. The same address is in{" "}
          <a className={enlaceTexto} href="/.well-known/security.txt">
            security.txt
          </a>
          .
        </p>
      </Apartado>
      <Apartado titulo="Connecting an AI assistant">
        <p>
          The <Link className={enlaceTexto} href="/docs">docs</Link> cover the MCP endpoint, how assistants sign in and every tool, with example requests.
        </p>
      </Apartado>
    </PaginaTexto>
  );
}
