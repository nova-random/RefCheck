// The candidate's own area, with an account of their own (separate from the recruiter's): their CV checked
// line by line, the people who can vouch for it, and job offers set against what is already confirmed.
import type { Metadata } from "next";
import { Suspense } from "react";
import { areaDelCandidato } from "@/lib/candidate-area";
import { Fuera } from "@/components/fc/brand";
import { CandidateArea } from "@/components/fc/CandidateArea";

export const metadata: Metadata = { title: "My verified CV · Fast check" };

async function Contenido() {
  const area = await areaDelCandidato();
  return (
    <Fuera quien={`${area.nombre} · ${area.ciudad}`}>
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
