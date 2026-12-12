import { Suspense } from "react";
import { Cargando } from "@/components/ui";
import { VistaPosicion } from "@/components/VistaPosicion";

export default function Page() {
  return (
    <Suspense fallback={<Cargando />}>
      <VistaPosicion />
    </Suspense>
  );
}
