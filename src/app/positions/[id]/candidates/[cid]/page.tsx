import { Suspense } from "react";
import { FichaCandidato } from "@/components/CandidateProfile";
import { Cargando } from "@/components/ui";

// Candidate profile. A teammate is designing the final version: this one shows the full check and
// what the position needs validated, so the flow works end to end in the meantime.
export default function Page() {
  return (
    <Suspense fallback={<Cargando />}>
      <FichaCandidato />
    </Suspense>
  );
}
