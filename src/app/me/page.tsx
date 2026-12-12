// The candidate's own area, with an account of their own (separate from the recruiter's): their CV checked
// line by line, the people who can vouch for it, and job offers set against what is already confirmed.
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { areaDelCandidato } from "@/lib/candidate-area";
import { areaDesdeCv, leerMiCv } from "@/lib/candidate-cv";
import { Fuera } from "@/components/fc/brand";
import { SignOut } from "@/components/SignOut";
import { hayCuentas, miPersona } from "@/lib/auth";
import { CandidateArea } from "@/components/fc/CandidateArea";

export const metadata: Metadata = { title: "My verified CV · Fast check" };

async function Contenido() {
  // A candidate who isn't a dataset person sees the CV they checked themselves; with none yet, they start by uploading it.
  const persona = await miPersona();
  let area;
  if (persona === null) {
    const cv = await leerMiCv();
    if (!cv) redirect("/me/verify");
    area = await areaDesdeCv(cv);
  } else area = await areaDelCandidato(persona);
  return (
    <Fuera
      quien={
        <span className="flex items-center gap-1">
          {[area.nombre, area.ciudad].filter(Boolean).join(" · ")}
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
