"use client";
// Profile of a candidate this server doesn't have but the browser kept a copy of (see lib/copy.ts).
import Link from "next/link";
import { useEffect, useState } from "react";
import { CandidateProfile } from "@/app/candidate-profile/CandidateProfile";
import type { Perfil } from "@/app/candidate-profile/data";
import { Aviso, Cargando, enlace } from "@/components/ui";
import { candidatoGuardado } from "@/lib/copy";

export function FromBrowser({ posId, cid, titulo, aviso }: { posId: string; cid: string; titulo: string; aviso: string }) {
  const [estado, setEstado] = useState<{ perfil?: Perfil; error?: string } | null>(null);

  useEffect(() => {
    const candidato = candidatoGuardado(posId, cid);
    if (!candidato) {
      Promise.resolve().then(() => setEstado({ error: aviso }));
      return;
    }
    fetch(`/api/positions/${posId}/candidates/${cid}/profile`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ candidato }),
    })
      .then((r) => r.json())
      .then((d: { perfil?: Perfil; error?: string }) => setEstado(d.perfil ? { perfil: d.perfil } : { error: d.error ?? aviso }))
      .catch(() => setEstado({ error: aviso }));
  }, [posId, cid, aviso]);

  if (!estado) return <Cargando />;
  if (estado.perfil)
    return (
      <CandidateProfile
        perfil={estado.perfil}
        migas={[{ href: "/", texto: "Positions" }, { href: `/positions/${posId}`, texto: titulo }, { texto: estado.perfil.candidate.name }]}
      />
    );
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col items-start gap-3 px-6 pt-8">
      <Aviso>{estado.error}</Aviso>
      <Link href={`/positions/${posId}`} className={enlace}>
        Back to {titulo}
      </Link>
    </main>
  );
}
