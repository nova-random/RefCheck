"use client";
// What the sign-in page's animations need to know about the visitor: whether they prefer reduced motion
// (then every animation shows its finished state) and whether the tab is hidden (then nothing runs).
import { useEffect, useState } from "react";

export function useMovimiento() {
  const [quieto, setQuieto] = useState(false);
  const [oculta, setOculta] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const alCambiar = () => setQuieto(mq.matches);
    alCambiar();
    mq.addEventListener("change", alCambiar);
    const alVer = () => setOculta(document.hidden);
    document.addEventListener("visibilitychange", alVer);
    return () => {
      mq.removeEventListener("change", alCambiar);
      document.removeEventListener("visibilitychange", alVer);
    };
  }, []);

  return { quieto, oculta };
}
