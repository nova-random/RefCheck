"use client";
// Prototype switcher: fixed bottom bar with prev/next, kept in the URL (?variant=). Arrow keys switch
// unless typing. Not rendered in production builds.
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";

export function useVariante<T extends { clave: string }>(variantes: readonly T[]) {
  const params = useSearchParams();
  const i = Math.max(0, variantes.findIndex((v) => v.clave === params.get("variant")));
  return { actual: variantes[i], indice: i };
}

export function VariantSwitcher({ variantes, indice }: { variantes: readonly { clave: string; nombre: string }[]; indice: number }) {
  const router = useRouter();
  const ruta = usePathname();
  const params = useSearchParams();

  const ir = (n: number) => {
    const v = variantes[(n + variantes.length) % variantes.length];
    const p = new URLSearchParams(params.toString());
    p.set("variant", v.clave);
    router.replace(`${ruta}?${p}`, { scroll: false });
  };

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t?.closest("input, textarea, select, [contenteditable]") || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "ArrowLeft") ir(indice - 1);
      if (e.key === "ArrowRight") ir(indice + 1);
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  });

  if (process.env.NODE_ENV === "production") return null;
  const v = variantes[indice];
  return (
    <div
      role="toolbar"
      aria-label="Variantes del prototipo"
      className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 rounded-full bg-zinc-900 p-1 text-white shadow-lg"
    >
      <button onClick={() => ir(indice - 1)} aria-label="Variante anterior" className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-zinc-700">
        ←
      </button>
      <span className="min-w-44 px-2 text-center text-sm">
        <span className="font-mono text-zinc-400">{v.clave.toUpperCase()}</span> · <span className="font-semibold">{v.nombre}</span>{" "}
        <span className="text-zinc-400">
          {indice + 1}/{variantes.length}
        </span>
      </span>
      <button onClick={() => ir(indice + 1)} aria-label="Variante siguiente" className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-zinc-700">
        →
      </button>
    </div>
  );
}
