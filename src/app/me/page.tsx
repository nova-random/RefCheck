// The candidate's own area, with an account of their own (separate from the recruiter's): their CV checked
// line by line, the people who can vouch for it, and job offers set against what is already confirmed.
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { areaDelCandidato } from "@/lib/candidate-area";
import { Fuera } from "@/components/fc/brand";
import { SignOut } from "@/components/SignOut";
import { hayCuentas, miPersona } from "@/lib/auth";
import { CandidateArea } from "@/components/fc/CandidateArea";

export const metadata: Metadata = { title: "My verified CV · Fast check" };

async function Contenido() {
  // A candidate with nothing on file starts by uploading their CV.
  const persona = await miPersona();
  if (persona === null) redirect("/me/verify");
  const area = await areaDelCandidato(persona);
  return (
    <Fuera
      quien={
        <span className="flex items-center gap-1">
          {area.nombre} · {area.ciudad}
          {hayCuentas && <SignOut />}
        </span>
      }
    >
      <CandidateArea area={area} />
    </Fuera>
  );
}

export default function Yo() {
  return (
    <Suspense>
      <Contenido />
    </Suspense>
  );
}
