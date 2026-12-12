// My validations: an anonymous dashboard. How many CV lines about this company's former employees it has
// answered for the network, how many it has used from others, and the balance between the two.
// Counts only: no person, job title or asking company is ever shown.
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { hayCuentas, quienSoy, DEMO } from "@/lib/auth";
import { panelDe, type Resultado } from "@/lib/validations";
import { ESTADO, FUENTES, F_BOLI, F_TITULAR, Marca } from "@/components/fc/brand";
import { Cargando } from "@/components/ui";

export const metadata: Metadata = { title: "My validations · Fast check" };

const NOMBRE: Record<Resultado, string> = { verificada: "Confirmed", matizada: "Corrected", desmentida: "Refuted", pendiente: "Waiting for a person" };
const ORDEN: Resultado[] = ["verificada", "matizada", "desmentida", "pendiente"];
const tarjeta = "rounded-xl border border-stone-200 bg-white px-6 py-5";
const rotulo = "text-[13.5px] font-semibold text-zinc-500";

async function Contenido() {
  await connection();
  const empresa = hayCuentas ? ((await quienSoy())?.empresa ?? DEMO.empresa) : DEMO.empresa;
  const p = await panelDe(empresa);
  const saldo = p.respondidas - p.consumidas;
  const recibidas = p.respondidas + p.porResultado.pendiente;
  const tope = Math.max(p.respondidas, p.consumidas, 1);
  const maxDia = Math.max(...p.porDia.map((d) => d.n), 1);

  return (
    <>
      <div className="max-w-3xl">
        <p className={rotulo}>My validations</p>
        <h1 className="mt-1 text-[40px] font-semibold leading-[1.05] tracking-tight" style={F_TITULAR}>
          {saldo > 0 ? `The network owes you ${saldo} validations` : saldo < 0 ? `You owe the network ${-saldo} validations` : "You and the network are even"}
        </h1>
        <p className="mt-3 text-[15.5px] leading-relaxed text-zinc-600">
          Every time another company checks a CV that names {p.empresa}, your records answer the line and you earn one validation. Every line of your own candidates that
          another company&apos;s records answer uses one.
        </p>
      </div>

      {p.ejemplo && (
        <p className="mt-6 border-l-[3px] border-[#2743D6] bg-white px-4 py-3 text-[14px] text-zinc-700">
          {empresa} has too few lines to fill this page yet: the figures answered about former employees are those of {p.empresa}, another company of the dataset.
        </p>
      )}

      {/* The balance */}
      <section className={`${tarjeta} mt-7`} aria-label="Balance">
        {(
          [
            ["Answered about your former employees", p.respondidas, "#2743D6"],
            ["Used for your own candidates", p.consumidas, "#14171F"],
          ] as const
        ).map(([texto, n, color]) => (
          <div key={texto} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-1.5 py-2.5 sm:grid-cols-[280px_minmax(0,1fr)_56px]">
            <p className="text-[15px] font-medium">{texto}</p>
            <div className="col-span-2 row-start-2 h-7 sm:col-span-1 sm:row-start-auto">
              <div className="h-full rounded-r-md" style={{ width: `${Math.max((n / tope) * 100, 1.5)}%`, background: color }} />
            </div>
            <p className="text-right text-[26px] font-semibold tabular-nums leading-none" style={F_TITULAR}>
              {n}
            </p>
          </div>
        ))}
        <p className="mt-2 border-t border-stone-200 pt-3 text-[14px] text-zinc-600">
          {saldo > 0
            ? `You can check ${saldo} more lines against other companies' records before you start to owe.`
            : saldo < 0
              ? "Answer the lines waiting for a person, or connect more of your records, to settle it."
              : "The next line you answer puts you ahead."}
        </p>
      </section>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        {/* What your records said */}
        <section className={tarjeta}>
          <p className={rotulo}>What your records said</p>
          <p className="mt-1 text-[15px]">
            <span className="text-[26px] font-semibold tabular-nums" style={F_TITULAR}>
              {recibidas}
            </span>{" "}
            lines received about your former employees
          </p>
          <div className="mt-4 flex h-3 overflow-hidden rounded-full" role="img" aria-label={ORDEN.map((r) => `${NOMBRE[r]} ${p.porResultado[r]}`).join(", ")}>
            {ORDEN.filter((r) => p.porResultado[r]).map((r) => (
              <span key={r} className="border-r-2 border-white last:border-r-0" style={{ width: `${(p.porResultado[r] / recibidas) * 100}%`, background: ESTADO[r].boli }} />
            ))}
          </div>
          <ul className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3">
            {ORDEN.map((r) => (
              <li key={r} className="flex items-center gap-2.5">
                <Marca estado={r} size={20} />
                <span className="text-[22px] font-semibold tabular-nums leading-none" style={F_TITULAR}>
                  {p.porResultado[r]}
                </span>
                <span className="text-[14px] text-zinc-600">{NOMBRE[r]}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* When they came */}
        <section className={tarjeta}>
          <p className={rotulo}>Lines received per day</p>
          <p className="mt-1 text-[15px] text-zinc-600">1 – 12 December</p>
          <ol className="mt-4 flex h-32 items-end gap-1.5" aria-label="Lines received per day">
            {p.porDia.map((d) => (
              <li key={d.dia} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${Number(d.dia.slice(8))} Dec: ${d.n}`}>
                <span className="text-[12px] tabular-nums text-zinc-500">{d.n || ""}</span>
                <span className="w-full rounded-t-[4px] bg-[#2743D6]" style={{ height: d.n ? `${(d.n / maxDia) * 78}%` : 2, opacity: d.n ? 1 : 0.25 }} />
                <span className="text-[12px] tabular-nums text-zinc-400">{Number(d.dia.slice(8))}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <section className={tarjeta}>
          <p className={rotulo}>Your team&apos;s time</p>
          <p className="mt-1 text-[15px]">
            <span className="text-[26px] font-semibold tabular-nums" style={F_TITULAR}>
              {p.automaticas} of {recibidas}
            </span>{" "}
            answered by {p.sistema ?? "your records"} alone
          </p>
          <p className="mt-2 text-[14px] text-zinc-600">
            {p.porResultado.pendiente
              ? `${p.porResultado.pendiente} are older than the HR system and wait for someone to look in the archive. They count once answered.`
              : "Nothing is waiting for a person."}
          </p>
        </section>
        <section className={tarjeta}>
          <p className={rotulo}>Anonymous by design</p>
          <p className="mt-2 -rotate-[0.6deg] text-[22px] leading-7 text-[#2743D6]" style={F_BOLI}>
            No names. No job titles. No one knows who asked.
          </p>
          <p className="mt-2 text-[14px] leading-relaxed text-zinc-600">
            This page only counts. You never see which former employee a line was about or which company asked, and they only learn whether the line matched your records.
          </p>
        </section>
      </div>
      <p className="mt-4 text-[13px] text-zinc-500">Example figures built from the hackathon dataset. The dates are made up.</p>
    </>
  );
}

export default function MisValidaciones() {
  return (
    <main className={`${FUENTES} mx-auto w-full max-w-6xl flex-1 px-6 py-10`}>
      <Suspense fallback={<Cargando />}>
        <Contenido />
      </Suspense>
    </main>
  );
}
