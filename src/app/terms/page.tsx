// /terms — the conditions for using RefCheck.
import type { Metadata } from "next";
import Link from "next/link";
import { Apartado, PaginaTexto, enlaceTexto } from "@/components/Publica";
import { SITIO } from "@/lib/agentes";

export const metadata: Metadata = {
  metadataBase: new URL(SITIO),
  title: "Terms · RefCheck",
  description: "The conditions for using RefCheck: what it is for, what it does not promise and what users agree to.",
  alternates: { canonical: "/terms" },
};

export default function Terms() {
  return (
    <PaginaTexto
      titulo="The terms for using RefCheck."
      entradilla="By creating an account or connecting an AI assistant to RefCheck you agree to these terms. They are short on purpose."
      actualizado="13 December 2026"
    >
      <Apartado titulo="What RefCheck is for">
        <p>
          RefCheck helps recruiters verify what a CV claims. Use it only for candidates who applied to a job at your company, or who agreed to be considered for
          one, and only for hiring.
        </p>
      </Apartado>
      <Apartado titulo="A check is not a decision">
        <p>
          A verdict says what the records show, not whether someone should be hired. Records can be incomplete or out of date. Do not reject a candidate on a
          RefCheck result alone: ask the candidate or a referee first, as the report suggests. You remain responsible for your hiring decisions and for complying
          with the employment and data protection laws that apply to you.
        </p>
      </Apartado>
      <Apartado titulo="Your account and your data">
        <p>
          Keep your password and personal keys to yourself, and revoke a key you no longer use in Connect AI. The CVs and jobs you add remain yours; we handle them
          as the <Link className={enlaceTexto} href="/privacy">privacy policy</Link> describes. Do not upload data you have no right to use.
        </p>
      </Apartado>
      <Apartado titulo="Availability">
        <p>
          RefCheck is offered as it is, without guarantees of availability or of the accuracy of third-party records. We may change or stop parts of it; if a
          change affects your data, we will say so in the app first.
        </p>
      </Apartado>
      <Apartado titulo="Questions">
        <p>
          Write to us through the <Link className={enlaceTexto} href="/contact">contact page</Link>.
        </p>
      </Apartado>
    </PaginaTexto>
  );
}
