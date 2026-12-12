"use client";
// Email test: send one real referee invitation to any inbox, to try the loop end to end (api/email-test).
// Pick the candidate to validate, the referee whose invitation goes out, and the address; the email carries the
// referee's own answer link, and the answer lands on the candidate's profile like any other.
import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Aviso, btn1, campo, enlace, etiquetaSeccion, Spinner, tarjeta, tMeta, tTitulo } from "@/components/ui";
import type { CandidatoPrueba } from "@/app/api/email-test/route";
import { api } from "@/lib/client";

interface Enviado {
  para: string;
  referente: string;
  empresa: string;
  asunto: string;
  enlace: string;
  perfil: string;
}

const clave = (c: CandidatoPrueba) => `${c.posicion}/${c.id}`;

export default function EmailTest() {
  const [candidatos, setCandidatos] = useState<CandidatoPrueba[] | null>(null);
  const [listo, setListo] = useState(true);
  const [elegido, setElegido] = useState("");
  const [contacto, setContacto] = useState("");
  const [para, setPara] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enviado, setEnviado] = useState<Enviado | null>(null);

  const cargar = () =>
    api<{ candidatos: CandidatoPrueba[]; listo: boolean }>("/api/email-test")
      .then((d) => {
        setCandidatos(d.candidatos);
        setListo(d.listo);
      })
      .catch((e: Error) => setError(e.message));

  useEffect(() => {
    cargar();
  }, []);

  const puestos = useMemo(() => {
    const m = new Map<string, CandidatoPrueba[]>();
    for (const c of candidatos ?? []) m.set(c.puesto, [...(m.get(c.puesto) ?? []), c]);
    return [...m];
  }, [candidatos]);
  const candidato = candidatos?.find((c) => clave(c) === elegido) ?? null;
  const abiertas = candidato?.invitaciones.filter((i) => !i.respondida) ?? [];

  function elegir(k: string) {
    setElegido(k);
    setEnviado(null);
    const c = candidatos?.find((x) => clave(x) === k);
    setContacto(c?.invitaciones.find((i) => !i.respondida)?.id ?? "");
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!candidato) return;
    setEnviando(true);
    setError(null);
    setEnviado(null);
    try {
      const r = await api<Omit<Enviado, "perfil">>("/api/email-test", {
        method: "POST",
        json: { posicion: candidato.posicion, candidato: candidato.id, contacto: contacto || null, para },
      });
      setEnviado({ ...r, perfil: `/positions/${candidato.posicion}/candidates/${candidato.id}` });
      await cargar();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  const sinInvitaciones = candidato && !candidato.invitaciones.length;
  const todasRespondidas = candidato && candidato.invitaciones.length > 0 && !abiertas.length;

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-7 px-7 pb-16 pt-8 max-[699px]:px-4">
      <header className="flex flex-col gap-2">
        <h1 className={tTitulo}>Email test</h1>
        <p className="max-w-[65ch] text-sm leading-relaxed text-muted">
          Send a real referee invitation to any inbox. The email is the one a referee gets, with their link to answer by chat or by voice. The
          answer shows up on the candidate&apos;s profile like any other.
        </p>
      </header>

      {!listo && <Aviso tono="revisar">Email isn&apos;t set up on this server: it needs RESEND_API_KEY and CORREO_REMITENTE.</Aviso>}

      <form onSubmit={enviar} className={`${tarjeta} flex flex-col gap-5 p-5`}>
        <label className="flex flex-col gap-1.5">
          <span className={etiquetaSeccion}>Candidate to validate</span>
          <select className={campo} value={elegido} onChange={(e) => elegir(e.target.value)} disabled={!candidatos} required>
            <option value="">{candidatos ? (candidatos.length ? "Choose a candidate" : "No checked candidates yet") : "Loading…"}</option>
            {puestos.map(([puesto, cs]) => (
              <optgroup key={puesto} label={puesto}>
                {cs.map((c) => (
                  <option key={clave(c)} value={clave(c)}>
                    {c.nombre}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>

        {candidato && (
          <div className="flex flex-col gap-1.5">
            <label htmlFor="referente" className={etiquetaSeccion}>
              Referee
            </label>
            {sinInvitaciones ? (
              <p className={tMeta}>
                No referees asked yet. We&apos;ll pick them the way &ldquo;Ask referees&rdquo; does and send you the first invitation; the rest stay
                in the outbox.
              </p>
            ) : todasRespondidas ? (
              <p className={tMeta}>Every referee of this candidate already answered. Choose another candidate.</p>
            ) : (
              <select id="referente" className={campo} value={contacto} onChange={(e) => setContacto(e.target.value)}>
                {candidato.invitaciones.map((i) => (
                  <option key={i.id} value={i.id} disabled={i.respondida}>
                    {i.referente} · {i.empresa}
                    {i.respondida ? " · answered" : i.enviadaA ? ` · last sent to ${i.enviadaA}` : ""}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}

        <label className="flex flex-col gap-1.5">
          <span className={etiquetaSeccion}>Send it to</span>
          <input
            className={campo}
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="name@example.com"
            value={para}
            onChange={(e) => setPara(e.target.value)}
            required
          />
          <span className={tMeta}>Any address works here: this screen doesn&apos;t redirect to the demo inbox.</span>
        </label>

        <div className="flex items-center gap-3">
          <button type="submit" className={btn1} disabled={!candidato || !para || enviando || !listo || Boolean(todasRespondidas)}>
            {enviando && <Spinner />}
            {enviando ? (sinInvitaciones ? "Picking the referee…" : "Sending…") : "Send invitation"}
          </button>
        </div>

        {error && <Aviso>{error}</Aviso>}
      </form>

      {enviado && (
        <section aria-live="polite" className="flex flex-col gap-2 rounded-panel bg-ok-tint px-5 py-4">
          <p className="text-base font-semibold text-ink">Sent to {enviado.para}</p>
          <p className="text-sm text-muted">
            &ldquo;{enviado.asunto}&rdquo;, as {enviado.referente} at {enviado.empresa} would get it.
          </p>
          <div className="flex flex-wrap gap-x-5">
            <a className={enlace} href={enviado.enlace} target="_blank" rel="noreferrer">
              Referee&apos;s answer page
            </a>
            <Link className={enlace} href={enviado.perfil}>
              Candidate&apos;s profile
            </Link>
          </div>
        </section>
      )}
    </main>
  );
}
