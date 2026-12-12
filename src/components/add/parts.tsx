"use client";
// Small pieces the "add candidates" variants share.
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { btn1, btn2, ChipPrioridad, ChipVeredicto, campo, enlace, Spinner } from "@/components/ui";
import { api } from "@/lib/client";
import type { Requisito } from "@/lib/positions";
import { prioridad } from "@/lib/priority";
import { ACEPTA, type Envio } from "./useAdd";

export function FilaEnvio({ e, posId, requisitos, compacta }: { e: Envio; posId: string; requisitos: Requisito[]; compacta?: boolean }) {
  const c = e.candidato;
  const pr = c && c.estado === "listo" ? prioridad(c, requisitos) : null;
  return (
    <li className="flex items-start gap-3 border-t border-stone-100 py-3">
      <span
        aria-hidden
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-sm font-bold ${
          e.estado === "error" ? "bg-red-50 text-red-700" : e.estado === "listo" ? "bg-emerald-50 text-emerald-700" : "bg-stone-100 text-zinc-500"
        }`}
      >
        {e.estado === "error" ? "!" : e.estado === "listo" ? "✓" : <Spinner />}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold">
            {c?.nombre || e.nombre}
            <span className="font-normal text-zinc-500"> · {e.origen}</span>
          </span>
          {pr && <ChipPrioridad nivel={pr.nivel} />}
          {!pr && c?.resultado && <ChipVeredicto veredicto={c.resultado.veredicto} />}
        </span>
        {e.estado === "enviando" && <span className="text-[13px] text-zinc-500">Leyendo su trayectoria y buscando quién coincidió con esta persona…</span>}
        {e.estado === "error" && <span className="text-[13px] text-red-800">{e.error}</span>}
        {pr && !compacta && <span className="text-[13px] text-zinc-600">{pr.titular}</span>}
        {c && e.estado === "listo" && (
          <Link href={`/positions/${posId}/candidates/${c.id}`} className={`${enlace} min-h-0 self-start py-1 text-[13px]`}>
            Ver su ficha
          </Link>
        )}
      </div>
    </li>
  );
}

/** Invisible file input plus a function to open it. */
export function useElegir(onFicheros: (fs: File[]) => void) {
  const ref = useRef<HTMLInputElement>(null);
  const input = (
    <input
      ref={ref}
      type="file"
      multiple
      accept={ACEPTA}
      className="hidden"
      onChange={(e) => {
        onFicheros([...(e.target.files ?? [])]);
        e.target.value = "";
      }}
    />
  );
  return { input, abrir: () => ref.current?.click() };
}

/** Drag-and-drop state for any element. */
export function useSoltar(onFicheros: (fs: File[]) => void) {
  const [encima, setEncima] = useState(false);
  return {
    encima,
    props: {
      onDragOver: (e: React.DragEvent) => {
        e.preventDefault();
        setEncima(true);
      },
      onDragLeave: () => setEncima(false),
      onDrop: (e: React.DragEvent) => {
        e.preventDefault();
        setEncima(false);
        onFicheros([...e.dataTransfer.files]);
      },
    },
  };
}

export function PegarTexto({ onEnviar, filas = 6, etiqueta = "Texto del CV" }: { onEnviar: (t: string) => void; filas?: number; etiqueta?: string }) {
  const [t, setT] = useState("");
  const id = useId();
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        onEnviar(t);
        setT("");
      }}
    >
      <label htmlFor={id} className="text-sm font-semibold">
        {etiqueta}
      </label>
      <textarea
        id={id}
        value={t}
        onChange={(e) => setT(e.target.value)}
        rows={filas}
        placeholder="Su CV, un resumen de LinkedIn o lo que te haya contado: trayectoria, empresas, fechas…"
        className={`${campo} min-h-0 py-2.5 text-sm`}
      />
      <button type="submit" disabled={!t.trim()} className={`${btn1} self-start`}>
        Añadir y comprobar
      </button>
    </form>
  );
}

export function EjemploRed({ onAnadir }: { onAnadir: (personaId: string, nombre: string, mentiras: boolean) => void }) {
  const [personas, setPersonas] = useState<{ id: string; nombre: string; rol: string }[]>([]);
  const [sel, setSel] = useState("R021");
  const [mentiras, setMentiras] = useState(true);
  useEffect(() => {
    api<{ personas: { id: string; nombre: string; rol: string }[] }>("/api/demo").then((d) => setPersonas(d.personas));
  }, []);
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor="ejemplo" className="text-sm font-semibold">
        CV de ejemplo de la red <span className="font-normal text-zinc-500">(para la demo)</span>
      </label>
      <select id="ejemplo" value={sel} onChange={(e) => setSel(e.target.value)} className={campo}>
        {personas.map((p) => (
          <option key={p.id} value={p.id}>
            {p.nombre} · {p.rol}
          </option>
        ))}
      </select>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" checked={mentiras} onChange={(e) => setMentiras(e.target.checked)} className="h-4 w-4 accent-zinc-900" />
          Con mentiras
        </label>
        <button
          onClick={() => onAnadir(sel, personas.find((p) => p.id === sel)?.nombre ?? sel, mentiras)}
          disabled={!personas.length}
          className={btn2}
        >
          Añadir
        </button>
      </div>
    </div>
  );
}

export const AVISO_CONSENTIMIENTO =
  "Al añadir un CV confirmas que el candidato sabe que lo contrastamos con la red. Antes de escribir a sus referencias, le pedimos permiso desde la posición.";
