import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { CandidateProfile } from "@/app/candidate-profile/CandidateProfile";
import { Aviso, Cargando, enlace } from "@/components/ui";
import { empresa } from "@/lib/company";
import { perfilDe } from "@/lib/profile";
import { obtener } from "@/lib/store";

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
  const perfil = pos && c ? perfilDe(c, pos, (await empresa()).nombre) : null;

  if (!pos || !c || !perfil)
    return (
      <main className="mx-auto flex w-full max-w-6xl flex-col items-start gap-3 px-6 pt-8">
        <Aviso tono={c ? "ambar" : undefined}>
          {!pos ? "Esa posición no existe." : !c ? "Ese candidato no existe." : (c.error ?? "Este CV aún no está comprobado. Compruébalo desde la posición.")}
        </Aviso>
        <Link href={pos ? `/positions/${pos.id}` : "/"} className={enlace}>
          {pos ? `Volver a ${pos.titulo}` : "Volver a posiciones"}
        </Link>
      </main>
    );

  return (
    <CandidateProfile
      perfil={perfil}
      migas={[{ href: "/", texto: "Posiciones" }, { href: `/positions/${pos.id}`, texto: pos.titulo }, { texto: perfil.candidate.name }]}
    />
  );
}
