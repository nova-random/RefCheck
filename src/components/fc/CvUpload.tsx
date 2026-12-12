"use client";
// The candidate's upload screen: their CV, and optionally their work-life report, checked line by line.
// The wording is the candidate's (lib/cv-review.ts): anything that doesn't match is "worth a look", with the
// usual reason first and one thing they can do. Signed in, the result is saved to their profile (/me); a
// recruiter only sees it when they apply to a job from there.
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import type { LineaRevisada, RevisionCv } from "@/lib/cv-review";
import { CV_EJEMPLO, VIDA_LABORAL_EJEMPLO } from "@/lib/cv-sample";
import { Aviso, Spinner } from "@/components/ui";
import { ESTADO, Marca, boton, boton2, entrada } from "./brand";

const ETIQUETA: Record<LineaRevisada["estado"], string> = { verificada: "Confirmed", matizada: "Worth a look", pendiente: "Not confirmed yet" };

interface Doc {
  fichero: File | null;
  texto: string;
}
const vacio: Doc = { fichero: null, texto: "" };
const tiene = (d: Doc) => Boolean(d.fichero || d.texto.trim());

export function CvUpload() {
  const [cv, setCv] = useState<Doc>(vacio);
  const [vida, setVida] = useState<Doc>(vacio);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState<(RevisionCv & { guardado?: boolean }) | null>(null);

  async function enviar(c: Doc, v: Doc) {
    setCargando(true);
    setError(null);
    const form = new FormData();
    if (c.fichero) form.set("cv", c.fichero);
    else form.set("cvTexto", c.texto);
    if (v.fichero) form.set("vidaLaboral", v.fichero);
    else if (v.texto.trim()) form.set("vidaTexto", v.texto);
    try {
      const res = await fetch("/api/me/verify", { method: "POST", body: form });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error ?? "Something went wrong. Try again in a moment.");
      setRevision(d as RevisionCv & { guardado?: boolean });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCargando(false);
    }
  }

  function comprobar(e: FormEvent) {
    e.preventDefault();
    if (tiene(cv)) void enviar(cv, vida);
  }

  function ejemplo() {
    const c = { fichero: null, texto: CV_EJEMPLO };
    const v = { fichero: null, texto: VIDA_LABORAL_EJEMPLO };
    setCv(c);
    setVida(v);
    void enviar(c, v);
  }

  if (revision)
    return (
      <Resultado
        r={revision}
        otra={() => {
          // "Add your work-life report" keeps the CV; "Check another CV" starts over.
          if (revision.vidaLaboral === "cruzada") {
            setCv(vacio);
            setVida(vacio);
          }
          setRevision(null);
        }}
      />
    );

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-8">
      <h1 className="text-[32px] font-semibold leading-[1.08] tracking-[-0.02em]">Check your CV before you apply</h1>
      <p className="mt-2 max-w-2xl text-[15.5px] leading-relaxed text-muted">
        We read your CV and confirm each line. Adding your work-life report confirms most jobs at once. Only you see the result until you apply to a job with it.
      </p>

      <form onSubmit={comprobar} className="mt-7">
        <div className="grid gap-5 md:grid-cols-2">
          <Subida
            id="cv"
            titulo="Your CV"
            ayuda="A PDF or a text file. You can also paste the text."
            doc={cv}
            setDoc={setCv}
            desactivado={cargando}
          />
          <Subida
            id="vida"
            titulo="Your work-life report"
            opcional
            ayuda={
              <>
                The <span lang="es">informe de vida laboral</span>, as a PDF from the Seguridad Social website. We only compare employers and dates, and we
                never keep the file.
              </>
            }
            doc={vida}
            setDoc={setVida}
            desactivado={cargando}
          />
        </div>

        {error && (
          <div className="mt-5">
            <Aviso tono="revisar">{error}</Aviso>
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button type="submit" className={boton} disabled={!tiene(cv) || cargando}>
            {cargando ? (
              <>
                <Spinner /> Reading your documents…
              </>
            ) : (
              "Check my CV"
            )}
          </button>
          <button type="button" className={boton2} onClick={ejemplo} disabled={cargando}>
            Try a sample
          </button>
          {cargando && <span className="text-[13.5px] text-muted">This takes about 10 seconds.</span>}
        </div>
      </form>
    </main>
  );
}

function Subida({
  id,
  titulo,
  ayuda,
  opcional,
  doc,
  setDoc,
  desactivado,
}: {
  id: string;
  titulo: string;
  ayuda: ReactNode;
  opcional?: boolean;
  doc: Doc;
  setDoc: (d: Doc) => void;
  desactivado: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [pegar, setPegar] = useState(false);
  const mostrarTexto = pegar || Boolean(doc.texto);
  return (
    <section className="flex flex-col rounded-panel border border-rule bg-surface px-5 py-5">
      <h2 className="text-[18px] font-semibold tracking-[-0.02em]">
        {titulo} {opcional && <span className="text-[14px] font-normal text-muted">· optional</span>}
      </h2>
      <p className="mt-1 text-[14px] leading-relaxed text-muted">{ayuda}</p>

      <input
        ref={input}
        id={`${id}-fichero`}
        type="file"
        accept=".pdf,.txt,application/pdf,text/plain"
        className="sr-only"
        disabled={desactivado}
        onChange={(e) => setDoc({ fichero: e.target.files?.[0] ?? null, texto: "" })}
      />
      {doc.fichero ? (
        <div className="mt-4 flex items-center justify-between gap-3 rounded-control border border-rule px-3 py-2.5">
          <span className="min-w-0 truncate text-[14.5px] font-medium">{doc.fichero.name}</span>
          <button
            type="button"
            className="shrink-0 text-[13.5px] font-medium text-accent hover:underline"
            disabled={desactivado}
            onClick={() => {
              setDoc(vacio);
              if (input.current) input.current.value = "";
            }}
          >
            Remove
          </button>
        </div>
      ) : mostrarTexto ? (
        <textarea
          aria-label={`${titulo}: pasted text`}
          value={doc.texto}
          onChange={(e) => setDoc({ fichero: null, texto: e.target.value })}
          rows={8}
          className={`${entrada} mt-4 font-mono text-[13px] leading-relaxed`}
          disabled={desactivado}
        />
      ) : (
        <label
          htmlFor={`${id}-fichero`}
          className="mt-4 flex min-h-28 cursor-pointer flex-col items-center justify-center rounded-control border border-dashed border-control-border px-4 text-center hover:bg-none-tint"
        >
          <span className="text-[15px] font-semibold">Choose a file</span>
          <span className="text-[13px] text-muted">PDF or .txt, up to 15 MB</span>
        </label>
      )}
      {!doc.fichero && (
        <button
          type="button"
          className="mt-2 self-start text-[13.5px] font-medium text-accent hover:underline"
          disabled={desactivado}
          onClick={() => {
            if (mostrarTexto) setDoc(vacio);
            setPegar(!mostrarTexto);
          }}
        >
          {mostrarTexto ? "Upload a file instead" : "Paste the text instead"}
        </button>
      )}
    </section>
  );
}

// ---------- the result ----------
function Resultado({ r, otra }: { r: RevisionCv & { guardado?: boolean }; otra: () => void }) {
  const confirmadas = r.lineas.filter((l) => l.estado === "verificada").length;
  const grupo = (tipo: LineaRevisada["tipo"]) => r.lineas.filter((l) => l.tipo === tipo);
  const subtitulo =
    r.vidaLaboral === "cruzada"
      ? "Lines that match your work-life report are confirmed. The rest are suggestions, not problems, and only you see them until you apply."
      : "Without your work-life report we can only confirm what's in our company register. Adding it confirms most lines at once.";

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[32px] font-semibold leading-[1.08] tracking-[-0.02em]">
            {confirmadas} of {r.lineas.length} lines of your CV are confirmed
          </h1>
          <p className="mt-2 max-w-2xl text-[15.5px] leading-relaxed text-muted">{subtitulo}</p>
          {r.guardado && <p className="mt-1 text-[13.5px] font-medium text-ok">Saved to your profile.</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <button className={boton2} onClick={otra}>
            {r.vidaLaboral === "cruzada" ? "Check another CV" : "Add your work-life report"}
          </button>
          {r.guardado && (
            <a href="/me" className={boton}>
              See jobs and apply
            </a>
          )}
        </div>
      </div>

      {(r.otroTitular || r.vidaLaboral === "no_reconocida") && (
        <div className="mt-5 max-w-3xl">
          <Aviso tono="revisar">
            {r.otroTitular
              ? `The work-life report is in the name of ${r.otroTitular}. If it isn't yours, upload your own so the comparison makes sense.`
              : "That file doesn't look like a work-life report, so we checked your CV on its own. You can add the report whenever you like."}
          </Aviso>
        </div>
      )}

      <div className="mt-7 grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <article className="bg-surface px-8 pb-9 pt-7 sm:px-10">
          <p className="text-[26px] font-semibold leading-tight">{r.nombre}</p>
          {(r.titular || r.ciudad) && <p className="mt-0.5 text-[15px] text-muted">{[r.titular, r.ciudad].filter(Boolean).join(" · ")}</p>}
          {(["experiencia", "formacion"] as const).map((tipo) =>
            grupo(tipo).length ? (
              <section key={tipo} className="mt-6">
                <h2 className="border-b border-ink pb-1 text-[13px] font-semibold text-muted">{tipo === "experiencia" ? "Experience" : "Education"}</h2>
                <ul>
                  {grupo(tipo).map((l) => (
                    <li key={l.id} className="relative border-b border-dotted border-control-border py-3.5 pl-9 last:border-b-0">
                      <span className="absolute left-0 top-3.5">
                        <Marca estado={l.estado} size={24} />
                      </span>
                      <p className="text-[16.5px] font-semibold leading-snug">{l.titulo}</p>
                      {l.tipo === "experiencia" && <p className="text-[14px] text-muted">{l.detalle}</p>}
                      <p className="mt-1 text-[13px] font-semibold" style={{ color: ESTADO[l.estado].boli }}>
                        {ETIQUETA[l.estado]}
                        {l.fuentes.length > 0 && <span className="font-normal text-muted"> · {l.fuentes.join(", ")}</span>}
                      </p>
                      <p className="mt-0.5 text-[14.5px] leading-relaxed">{l.nota}</p>
                      {l.sugerencia && <p className="mt-0.5 text-[14px] leading-relaxed text-muted">{l.sugerencia}</p>}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null,
          )}
        </article>

        <aside className="flex flex-col gap-7">
          {r.notas.length > 0 && (
            <section>
              <h2 className="text-[18px] font-semibold tracking-[-0.02em]">A few things worth a look</h2>
              <ul className="mt-3 flex flex-col gap-3">
                {r.notas.map((n, i) => (
                  <li key={i} className="rounded-panel border border-rule bg-surface px-4 py-3.5">
                    <p className="text-[14.5px] font-semibold leading-snug">{n.titulo}</p>
                    <p className="mt-1 text-[13.5px] leading-relaxed text-muted">{n.texto}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {r.noEnCv.length > 0 && (
            <section>
              <h2 className="text-[18px] font-semibold tracking-[-0.02em]">On your report, not on your CV</h2>
              <p className="mt-1 text-[13.5px] leading-relaxed text-muted">Leaving jobs out is your choice. Only you see this list.</p>
              <ul className="mt-3 overflow-hidden rounded-panel border border-rule bg-surface">
                {r.noEnCv.map((t, i) => (
                  <li key={i} className="border-b border-rule px-4 py-3 last:border-b-0">
                    <p className="text-[14.5px] font-semibold">{t.empresa}</p>
                    <p className="text-[13.5px] text-muted">{t.fechas}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {r.colegas.length > 0 && (
            <section>
              <h2 className="text-[18px] font-semibold tracking-[-0.02em]">People who could confirm a line</h2>
              <p className="mt-1 text-[13.5px] leading-relaxed text-muted">Nobody is contacted about you unless you ask for it.</p>
              <ul className="mt-3 overflow-hidden rounded-panel border border-rule bg-surface">
                {r.colegas.map((c) => (
                  <li key={c.nombre} className="border-b border-rule px-4 py-3 last:border-b-0">
                    <p className="text-[14.5px] font-semibold">{c.nombre}</p>
                    <p className="text-[13.5px] leading-relaxed text-muted">{c.motivo}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </main>
  );
}
