"use client";
// The candidate's own area: the CV on paper with the reviewer's pen marks, the people who can vouch for
// each line, and job offers set against what is already confirmed.
// Actions (asking a contact, adding one, applying) only change this screen until the back end stores them.
import { useState, type FormEvent } from "react";
import type { AreaCandidato, Contacto, LineaCv, Oferta } from "@/lib/candidate-area";
import { ESTADO, Etiqueta, F_PAPEL, F_TITULAR, Marca, Nota, boton, boton2, entrada } from "./brand";

type Pestana = "cv" | "contactos" | "ofertas";

export function CandidateArea({ area }: { area: AreaCandidato }) {
  const [pestana, setPestana] = useState<Pestana>("cv");
  const [contactos, setContactos] = useState<Contacto[]>(area.contactos);
  const [lineaElegida, setLineaElegida] = useState<string | null>(null);
  const [solicitadas, setSolicitadas] = useState<string[]>([]);

  const confirmadas = area.lineas.filter((l) => l.estado === "verificada").length;
  const porResolver = area.lineas.filter((l) => l.estado !== "verificada");
  const PESTANAS: { id: Pestana; texto: string; n: number }[] = [
    { id: "cv", texto: "My CV", n: area.lineas.length },
    { id: "contactos", texto: "My contacts", n: contactos.length },
    { id: "ofertas", texto: "Job offers", n: area.ofertas.length },
  ];
  const pedirPara = (linea: string) => {
    setLineaElegida(linea);
    setPestana("contactos");
  };

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[32px] font-semibold leading-[1.08] tracking-tight" style={F_TITULAR}>
            {confirmadas} of {area.lineas.length} lines of your CV are confirmed
          </h1>
          <p className="mt-2 max-w-2xl text-[15.5px] leading-relaxed text-[#555B69]">
            Each line is checked once, with your former employers&apos; records or with people who worked with you. A confirmed line stays confirmed for every company you
            apply to.
          </p>
        </div>
        <button className={boton2}>Upload a new CV</button>
      </div>

      <div role="tablist" aria-label="Sections" className="mt-7 flex gap-1 border-b border-[#DADDE3]">
        {PESTANAS.map((p) => (
          <button
            key={p.id}
            role="tab"
            aria-selected={pestana === p.id}
            onClick={() => setPestana(p.id)}
            className={`-mb-px min-h-11 border-b-2 px-4 text-[15px] font-semibold transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#2743D6] ${
              pestana === p.id ? "border-[#2743D6] text-[#14171F]" : "border-transparent text-[#555B69] hover:text-[#14171F]"
            }`}
          >
            {p.texto} <span className="ml-1 font-normal tabular-nums text-[#8A90A0]">{p.n}</span>
          </button>
        ))}
      </div>

      {pestana === "cv" && <Cv area={area} porResolver={porResolver} pedirPara={pedirPara} />}
      {pestana === "contactos" && <Contactos area={area} contactos={contactos} setContactos={setContactos} lineaElegida={lineaElegida} />}
      {pestana === "ofertas" && <Ofertas ofertas={area.ofertas} solicitadas={solicitadas} solicitar={(id) => setSolicitadas((s) => [...s, id])} />}
    </main>
  );
}

// ---------- My CV ----------
function Cv({ area, porResolver, pedirPara }: { area: AreaCandidato; porResolver: LineaCv[]; pedirPara: (linea: string) => void }) {
  const grupo = (tipo: LineaCv["tipo"]) => area.lineas.filter((l) => l.tipo === tipo);
  return (
    <div className="mt-7 grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
      <article className="bg-white px-8 pb-9 pt-7 shadow-[0_1px_0_rgba(0,0,0,.06),0_22px_44px_-18px_rgba(20,23,31,.38)] sm:px-10" style={F_PAPEL}>
        <p className="text-[26px] font-semibold leading-tight">{area.nombre}</p>
        <p className="mt-0.5 text-[15px] text-[#555B69]">
          {area.titular} · {area.ciudad}
        </p>
        {(["experiencia", "formacion"] as const).map((tipo) => (
          <section key={tipo} className="mt-6">
            <h2 className="border-b border-[#14171F] pb-1 text-[11.5px] font-semibold uppercase tracking-[0.14em]">{tipo === "experiencia" ? "Experience" : "Education"}</h2>
            <ul>
              {grupo(tipo).map((l) => (
                <li key={l.id} className="relative border-b border-dotted border-[#C9CDD6] py-3.5 pl-9 last:border-b-0">
                  <span className="absolute left-0 top-3.5">
                    <Marca estado={l.estado} size={24} />
                  </span>
                  <p className={`text-[16.5px] font-semibold leading-snug ${l.estado === "matizada" ? "underline decoration-wavy decoration-[#B86E00] underline-offset-4" : ""}`}>{l.titulo}</p>
                  {l.tipo === "experiencia" && <p className="text-[14px] text-[#555B69]">{l.detalle}</p>}
                  <p className="mt-0.5">
                    <Nota estado={l.estado}>{l.nota}</Nota>
                  </p>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </article>

      <aside>
        <h2 className="text-[18px] font-semibold tracking-tight" style={F_TITULAR}>
          {porResolver.length ? `${porResolver.length} lines need something from you` : "Nothing left to do"}
        </h2>
        <ul className="mt-3 flex flex-col gap-3">
          {porResolver.map((l) => (
            <li key={l.id} className="rounded-xl border border-[#E3E4E8] bg-white px-4 py-3.5">
              <Etiqueta estado={l.estado} />
              <p className="mt-2 text-[14.5px] font-semibold leading-snug">{l.titulo}</p>
              <p className="mt-1 text-[13.5px] leading-relaxed text-[#555B69]">
                {l.estado === "matizada"
                  ? "A recruiter will see the employer's version beside yours. Fix the line, or ask a colleague to back yours."
                  : l.tipo === "formacion"
                    ? "Upload the certificate, or let us ask the school."
                    : "Name someone who worked with you there."}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {l.tipo === "formacion" ? (
                  <button className={boton2}>Upload the certificate</button>
                ) : (
                  <>
                    {l.estado === "matizada" && <button className={boton2}>Fix the line</button>}
                    <button className={boton2} onClick={() => pedirPara(l.id)}>
                      Ask a colleague
                    </button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-[13px] leading-relaxed text-[#555B69]">Nobody is contacted about you unless you ask for it here.</p>
      </aside>
    </div>
  );
}

// ---------- My contacts ----------
const ESTADO_CONTACTO: Record<Contacto["estado"], string> = { sugerido: "Not asked yet", invitado: "Asked today · waiting for an answer", respondio: "Answered" };

function Contactos({
  area,
  contactos,
  setContactos,
  lineaElegida,
}: {
  area: AreaCandidato;
  contactos: Contacto[];
  setContactos: (f: (c: Contacto[]) => Contacto[]) => void;
  lineaElegida: string | null;
}) {
  const experiencias = area.lineas.filter((l) => l.tipo === "experiencia");
  const [nombre, setNombre] = useState("");
  const [correo, setCorreo] = useState("");
  const [linea, setLinea] = useState(lineaElegida ?? experiencias[0]?.id ?? "");
  const lineaDe = (id: string) => area.lineas.find((l) => l.id === id);

  function anadir(e: FormEvent) {
    e.preventDefault();
    if (!nombre.trim() || !correo.trim()) return;
    setContactos((c) => [...c, { id: `nuevo-${c.length}`, nombre: nombre.trim(), motivo: `Added by you · ${correo.trim()}`, relacion: null, linea, estado: "invitado" }]);
    setNombre("");
    setCorreo("");
  }

  return (
    <div className="mt-7 grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
      <section>
        <h2 className="text-[18px] font-semibold tracking-tight" style={F_TITULAR}>
          People who can vouch for a line
        </h2>
        <p className="mt-1 text-[14.5px] text-[#555B69]">Suggested because they were at the same company at the same time as you. They get one e-mail with three short questions.</p>
        <ul className="mt-4 overflow-hidden rounded-xl border border-[#E3E4E8] bg-white">
          {contactos.map((c) => {
            const l = lineaDe(c.linea);
            return (
              <li key={c.id} className={`flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-[#E3E4E8] px-5 py-4 last:border-b-0 ${lineaElegida === c.linea ? "bg-[#F4F6FF]" : ""}`}>
                <div className="min-w-0 flex-1 basis-64">
                  <p className="text-[15.5px] font-semibold">{c.nombre}</p>
                  <p className="text-[13.5px] text-[#555B69]">{c.motivo}</p>
                  {c.relacion && <p className="text-[13.5px] text-[#555B69]">{c.relacion}</p>}
                  {l && (
                    <p className="mt-1.5 text-[13.5px]">
                      Can vouch for: <span className="font-semibold">{l.titulo}</span>
                    </p>
                  )}
                </div>
                {c.estado === "sugerido" ? (
                  <button className={boton} onClick={() => setContactos((cs) => cs.map((x) => (x.id === c.id ? { ...x, estado: "invitado" } : x)))}>
                    Ask {c.nombre.split(" ")[0]}
                  </button>
                ) : (
                  <span className="text-[13.5px] font-semibold" style={{ color: ESTADO.pendiente.boli }}>
                    {ESTADO_CONTACTO[c.estado]}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <form onSubmit={anadir} className="self-start rounded-xl border border-[#E3E4E8] bg-white px-5 py-5">
        <h2 className="text-[18px] font-semibold tracking-tight" style={F_TITULAR}>
          Add someone else
        </h2>
        <label htmlFor="c-nombre" className="mt-4 block text-[13.5px] font-semibold">
          Name
        </label>
        <input id="c-nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} className={`${entrada} mt-1`} autoComplete="off" />
        <label htmlFor="c-correo" className="mt-3 block text-[13.5px] font-semibold">
          Work e-mail
        </label>
        <input id="c-correo" type="email" value={correo} onChange={(e) => setCorreo(e.target.value)} className={`${entrada} mt-1`} autoComplete="off" />
        <label htmlFor="c-linea" className="mt-3 block text-[13.5px] font-semibold">
          Which line can they vouch for?
        </label>
        <select id="c-linea" value={linea} onChange={(e) => setLinea(e.target.value)} className={`${entrada} mt-1`}>
          {experiencias.map((l) => (
            <option key={l.id} value={l.id}>
              {l.titulo} · {l.empresa}
            </option>
          ))}
        </select>
        <button type="submit" disabled={!nombre.trim() || !correo.trim()} className={`${boton} mt-5 w-full`}>
          Add and ask them
        </button>
      </form>
    </div>
  );
}

// ---------- Job offers: the marketplace ----------
const COBERTURA = {
  confirmado: { estado: "verificada", texto: "Backed by a confirmed line" },
  sin_confirmar: { estado: "pendiente", texto: "On your CV, not confirmed yet" },
  falta: { estado: "desmentida", texto: "Not on your CV" },
} as const;
const OPCIONES = {
  altas: { texto: "High chances", estado: "verificada", n: 0 },
  medias: { texto: "Fair chances", estado: "matizada", n: 1 },
  bajas: { texto: "Low chances", estado: "pendiente", n: 2 },
} as const;
const hace = (d: number) => (d === 1 ? "Published yesterday" : `Published ${d} days ago`);

function Ofertas({ ofertas, solicitadas, solicitar }: { ofertas: Oferta[]; solicitadas: string[]; solicitar: (id: string) => void }) {
  const [busca, setBusca] = useState("");
  const [lugar, setLugar] = useState("all");
  const [area, setArea] = useState("all");
  const [soloMias, setSoloMias] = useState(false);
  const [orden, setOrden] = useState<"encaje" | "recientes">("encaje");
  const [abierta, setAbierta] = useState<string | null>(null);

  const lugares = [...new Set(ofertas.map((o) => o.lugar))].sort();
  const areas = [...new Set(ofertas.map((o) => o.departamento))].sort();
  
  const q = busca.trim().toLowerCase();
  const visibles = ofertas
    .filter((o) => !q || `${o.titulo} ${o.empresa} ${o.descripcion}`.toLowerCase().includes(q))
    .filter((o) => lugar === "all" || o.lugar === lugar)
    .filter((o) => area === "all" || o.departamento === area)
    .filter((o) => !soloMias || o.verificacion > 0)
    .sort((a, b) => (orden === "recientes" ? a.hace - b.hace : OPCIONES[a.opciones].n - OPCIONES[b.opciones].n || b.verificacion - a.verificacion || a.hace - b.hace));

  return (
    <div className="mt-7 grid gap-8 lg:grid-cols-[230px_minmax(0,1fr)]">
      <form className="flex flex-col gap-4 self-start" onSubmit={(e) => e.preventDefault()} aria-label="Filter the offers">
        <div>
          <label htmlFor="o-busca" className="block text-[13.5px] font-semibold">
            Search
          </label>
          <input id="o-busca" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Job title or company" className={`${entrada} mt-1`} autoComplete="off" />
        </div>
        <div>
          <label htmlFor="o-lugar" className="block text-[13.5px] font-semibold">
            Where
          </label>
          <select id="o-lugar" value={lugar} onChange={(e) => setLugar(e.target.value)} className={`${entrada} mt-1`}>
            <option value="all">Anywhere</option>
            {lugares.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="o-area" className="block text-[13.5px] font-semibold">
            Team
          </label>
          <select id="o-area" value={area} onChange={(e) => setArea(e.target.value)} className={`${entrada} mt-1`}>
            <option value="all">Any team</option>
            {areas.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
        </div>
        <label htmlFor="o-mias" className="flex min-h-11 cursor-pointer items-start gap-2.5 text-[14px] leading-snug">
          <input id="o-mias" type="checkbox" checked={soloMias} onChange={(e) => setSoloMias(e.target.checked)} className="mt-0.5 h-[18px] w-[18px] accent-[#2743D6]" />
          Only offers where a confirmed line of my CV counts
        </label>
      </form>

      <section>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-[18px] font-semibold tracking-tight" style={F_TITULAR}>
            {visibles.length} open {visibles.length === 1 ? "position" : "positions"} in the network
          </h2>
          <div className="flex items-center gap-2 text-[14px]">
            <label htmlFor="o-orden" className="text-[#555B69]">
              Sort by
            </label>
            <select id="o-orden" value={orden} onChange={(e) => setOrden(e.target.value as "encaje" | "recientes")} className="min-h-10 rounded-lg border border-[#C9CDD6] bg-white px-2.5 font-semibold">
              <option value="encaje">Where I have the best chances</option>
              <option value="recientes">Most recent</option>
            </select>
          </div>
        </div>

        <ul className="mt-4 flex flex-col gap-3">
          {visibles.length === 0 && <li className="rounded-xl border border-[#E3E4E8] bg-white px-5 py-10 text-center text-[14.5px] text-[#555B69]">No offer matches these filters. Clear one to see more.</li>}
          {visibles.map((o) => {
            const op = OPCIONES[o.opciones];
            const tono = ESTADO[op.estado];
            const hecha = solicitadas.includes(o.id);
            const abre = abierta === o.id;
            return (
              <li key={o.id} className="rounded-xl border border-[#E3E4E8] bg-white">
                <div className="flex flex-wrap items-start gap-x-5 gap-y-3 px-5 py-4">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-[#EEF1FE] text-[17px] font-semibold text-[#2743D6]" style={F_TITULAR} aria-hidden>
                    {o.empresa[0]}
                  </span>
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="text-[18px] font-semibold leading-tight tracking-tight" style={F_TITULAR}>
                      {o.titulo}
                    </p>
                    <p className="mt-0.5 text-[14px] text-[#555B69]">
                      {o.empresa} · {o.lugar} · {o.departamento}
                    </p>
                    <p className="mt-0.5 text-[13px] text-[#8A90A0]">{hace(o.hace)}</p>
                  </div>
                  <div className="w-full shrink-0 sm:w-[230px]">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="text-[30px] font-semibold tabular-nums leading-none tracking-tight" style={F_TITULAR}>
                        {o.verificacion}%
                      </p>
                      <span className="whitespace-nowrap rounded-md border px-2 py-1 text-[12.5px] font-semibold" style={{ color: tono.boli, background: tono.fondo, borderColor: tono.borde }}>
                        {op.texto}
                      </span>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#E9EBF0]" role="img" aria-label={`${o.verificacion}% of what this job asks for is verified on your CV`}>
                      <div className="h-full rounded-full bg-[#2743D6]" style={{ width: `${o.verificacion}%` }} />
                    </div>
                    <p className="mt-1.5 text-[13px] leading-snug text-[#555B69]">of what this job asks for is verified on your CV</p>
                  </div>
                </div>
                <p className="border-t border-[#EEF0F3] px-5 py-2.5 text-[13.5px] font-medium" style={{ color: o.opciones === "bajas" ? "#555B69" : "#14171F" }}>
                  {o.porque}
                </p>

                {abre && (
                  <div className="border-t border-dashed border-[#E3E4E8] px-5 py-4">
                    <p className="max-w-[65ch] text-[14.5px] leading-relaxed">{o.descripcion}</p>
                    <ul className="mt-3 flex flex-col gap-2">
                      {o.requisitos.map((r) => (
                        <li key={r.texto} className="flex items-start gap-2.5 text-[14.5px] leading-snug">
                          <span className="mt-0.5">
                            <Marca estado={COBERTURA[r.cobertura].estado} size={18} />
                          </span>
                          <span>
                            {r.texto}
                            <span className="block text-[13px] text-[#555B69]">{COBERTURA[r.cobertura].texto}</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="flex flex-wrap gap-2 border-t border-[#E3E4E8] px-5 py-3">
                  <button className={hecha ? boton2 : boton} disabled={hecha} onClick={() => solicitar(o.id)}>
                    {hecha ? "Applied with your verified CV" : "Apply with my verified CV"}
                  </button>
                  <button className={boton2} aria-expanded={abre} onClick={() => setAbierta(abre ? null : o.id)}>
                    {abre ? "Hide the details" : "See the offer"}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
        <p className="mt-3 text-[13px] text-[#555B69]">
          The percentage is the share of the job&apos;s requirements backed by confirmed lines of your CV, with key requirements counting double. The chances are an estimate
          from that percentage and from what is on your CV, not a prediction from past hires.
        </p>
        <p className="mt-2 text-[13px] text-[#555B69]">Example offers: the dataset has no job openings, so these are the app&apos;s example positions under companies of the dataset.</p>
      </section>
    </div>
  );
}
