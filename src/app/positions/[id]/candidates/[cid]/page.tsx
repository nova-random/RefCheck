import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Aviso, Cargando, enlace, FranjaSimulado } from "@/components/ui";
import { empresa } from "@/lib/company";
import { perfilDe } from "@/lib/profile";
import { evaluadosDe } from "@/lib/perfil-verificado";
import { candidatoSimulado } from "@/lib/positions";
import { obtener } from "@/lib/store";
import { Ficha as FichaReferentes } from "./Ficha";
import { FromBrowser } from "./FromBrowser";

// A candidate's profile within a position: the teammate's profile screen, fed with this CV's check.
export default function Page({ params }: PageProps<"/positions/[id]/candidates/[cid]">) {
  return (
    <Suspense fallback={<Cargando />}>
      <Ficha params={params} />
    </Suspense>
  );
}

async function Ficha({ params }: Pick<PageProps<"/positions/[id]/candidates/[cid]">, "params">) {
  await connection();
  const { id, cid } = await params;
  const pos = await obtener(id);
  const c = pos?.candidatos.find((x) => x.id === cid);
  const perfil = pos && c ? perfilDe(c, pos, (await empresa()).nombre, await evaluadosDe(c)) : null;

  // Unknown here but maybe kept by the browser (Vercel without shared storage).
  if (pos && !c) return <FromBrowser posId={pos.id} cid={cid} titulo={pos.titulo} aviso="That candidate doesn't exist." />;

  if (!pos || !c || !perfil)
    return (
      <main className="mx-auto flex w-full max-w-6xl flex-col items-start gap-3 px-6 pt-8">
        <Aviso tono={c ? "ambar" : undefined}>
          {!pos ? "That position doesn't exist." : !c ? "That candidate doesn't exist." : (c.error ?? "This CV hasn't been checked yet. Check it from the position.")}
        </Aviso>
        <Link href={pos ? `/positions/${pos.id}` : "/"} className={enlace}>
          {pos ? `Back to ${pos.titulo}` : "Back to positions"}
        </Link>
      </main>
    );

  return (
    <>
      <FranjaSimulado motivo={candidatoSimulado(c)} />
      <FichaReferentes
      posId={pos.id}
      candidato={c}
      perfil={perfil}
      migas={[{ href: "/", texto: "Positions" }, { href: `/positions/${pos.id}`, texto: pos.titulo }, { texto: perfil.candidate.name }]}
      />
    </>
  );
}
