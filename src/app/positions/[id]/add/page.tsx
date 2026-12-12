import { Suspense } from "react";
import { AnadirCandidatos } from "@/components/AddCandidates";
import { Cargando } from "@/components/ui";

export default function Page() {
  return (
    <Suspense fallback={<Cargando />}>
      <AnadirCandidatos />
    </Suspense>
  );
}
