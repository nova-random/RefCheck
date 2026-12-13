"use client";
// The sign-in page's flow scene, running on its own: a CV opens, each line is settled, the verdict is written back.
import { Escena } from "@/app/login/Escena";
import { useMovimiento } from "@/app/login/movimiento";

export function EscenaViva() {
  const { quieto, oculta } = useMovimiento();
  return <Escena parado={false} quieto={quieto} oculta={oculta} />;
}
