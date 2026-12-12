"use client";
// Pieces of the "add candidates" screen.
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { btn1, btn2, ChipPrioridad, ChipVeredicto, campo, enlace, Spinner } from "@/components/ui";
import { api } from "@/lib/client";
import type { Requisito } from "@/lib/positions";
import { prioridad } from "@/lib/priority";
import { ACEPTA, type Envio } from "./useAdd";

export function FilaEnvio({ e, posId, requisitos }: { e: Envio; posId: string; requisitos: Requisito[] }) {
  const c = e.candidato;
  const pr = c && c.estado === "listo" ? prioridad(c, requisitos) : null;
  return (
    <li className="flex items-start gap-3 border-t border-rule py-3">
      <span
        aria-hidden
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-panel text-sm font-semibold ${
          e.estado === "error" ? "bg-risk-tint text-risk" : e.estado === "listo" ? "bg-ok-tint text-ok" : "bg-none-tint text-muted"
        }`}
      >
        {e.estado === "error" ? "!" : e.estado === "listo" ? "✓" : <Spinner />}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold">
            {c?.nombre || e.nombre}
            <span className="font-normal text-muted"> · {e.origen}</span>
          </span>
          {pr && <ChipPrioridad nivel={pr.nivel} />}
          {!pr && c?.resultado && <ChipVeredicto veredicto={c.resultado.veredicto} />}
        </span>
        {e.estado === "enviando" && <span className="text-[13px] text-muted">Reading their history and looking for who worked with this person…</span>}
        {e.estado === "error" && <span className="text-[13px] text-risk">{e.error}</span>}
        {e.aviso && <span className="text-[13px] text-muted">{e.aviso}</span>}
        {!e.aviso && pr && <span className="text-[13px] text-muted">{pr.titular}</span>}
        {c && e.estado === "listo" && (
          <Link href={`/positions/${posId}/candidates/${c.id}`} className={`${enlace} min-h-0 self-start py-1 text-[13px]`}>
            View profile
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

export function PegarTexto({ onEnviar, filas = 6, etiqueta = "CV text" }: { onEnviar: (t: string) => void; filas?: number; etiqueta?: string }) {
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
        placeholder="Their CV, a LinkedIn summary or what they told you: history, companies, dates…"
        className={`${campo} min-h-0 py-2.5 text-sm`}
      />
      <button type="submit" disabled={!t.trim()} className={`${btn1} self-start`}>
        Add and check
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
        Example CV from the network <span className="font-normal text-muted">(for the demo)</span>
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
          <input type="checkbox" checked={mentiras} onChange={(e) => setMentiras(e.target.checked)} className="h-4 w-4" />
          With lies
        </label>
        <button
          onClick={() => onAnadir(sel, personas.find((p) => p.id === sel)?.nombre ?? sel, mentiras)}
          disabled={!personas.length}
          className={btn2}
        >
          Add
        </button>
      </div>
    </div>
  );
}

export const AVISO_CONSENTIMIENTO =
  "By adding a CV you confirm the candidate knows we check it against the network. Before contacting their references, we ask for their permission from the position.";
