// /privacy — what personal data RefCheck handles, why, who processes it and for how long.
import type { Metadata } from "next";
import Link from "next/link";
import { Apartado, PaginaTexto, enlaceTexto, lista } from "@/components/Publica";
import { SITIO } from "@/lib/agentes";

export const metadata: Metadata = {
  metadataBase: new URL(SITIO),
  title: "Privacy · RefCheck",
  description: "What personal data RefCheck handles, why, who processes it and how to ask for it to be deleted.",
  alternates: { canonical: "/privacy" },
};

export default function Privacy() {
  return (
    <PaginaTexto
      titulo="What we keep, why, and how to have it removed."
      entradilla="RefCheck handles personal data by nature: CVs and what people say about them. This page says what that data is, what it is used for and who else touches it."
      actualizado="13 December 2026"
    >
      <Apartado titulo="Data we handle">
        <ul className={lista}>
          <li>
            <strong className="font-semibold">Recruiter accounts:</strong> name, company, work email and password (stored hashed by the sign-in provider).
          </li>
          <li>
            <strong className="font-semibold">Candidates:</strong> the CVs a recruiter adds, the claims read from them and the result of each check.
          </li>
          <li>
            <strong className="font-semibold">Referees:</strong> the contact details used to reach them and their answers, by chat or by call.
          </li>
          <li>
            <strong className="font-semibold">Connections:</strong> the AI assistants and personal keys a recruiter connects, and when they were last used.
          </li>
        </ul>
      </Apartado>
      <Apartado titulo="What it is used for">
        <p>
          Only to verify the CVs a recruiter adds and to show them the result. We do not sell data, show ads or use CVs to train models. Each company sees only its
          own jobs and candidates; the database enforces it on every request.
        </p>
      </Apartado>
      <Apartado titulo="Who processes it for us">
        <ul className={lista}>
          <li>Supabase: database and sign-in.</li>
          <li>Vercel: hosting of the app.</li>
          <li>Anthropic (Claude): reading CVs and writing reports.</li>
          <li>ElevenLabs and Twilio: calls with referees.</li>
          <li>Resend: emails to referees.</li>
          <li>Nova: the professional network the claims are checked against.</li>
        </ul>
      </Apartado>
      <Apartado titulo="How long we keep it">
        <p>
          As long as the recruiter&apos;s company uses RefCheck for that job. When a job or an account is deleted, its candidates, checks and referee answers go with it. Data marked as
          simulated in the app is sample data made for demonstrations and does not describe real people.
        </p>
      </Apartado>
      <Apartado titulo="Your rights">
        <p>
          You can ask to see, correct or delete the data about you, or object to its use. Tell us through the <Link className={enlaceTexto} href="/contact">contact page</Link>{" "}
          and we will answer within 30 days.
        </p>
      </Apartado>
    </PaginaTexto>
  );
}
