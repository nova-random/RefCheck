"use client";
// A platform's logo, from its site's icon. Falls back to its initial if the icon can't load (offline).
import { useEffect, useState } from "react";

const DOMINIOS: Record<string, string> = {
  greenhouse: "greenhouse.com",
  lever: "lever.co",
  ashby: "ashbyhq.com",
  personio: "personio.com",
  teamtailor: "teamtailor.com",
  recruitee: "recruitee.com",
  factorial: "factorialhr.com",
  workable: "workable.com",
  smartrecruiters: "smartrecruiters.com",
  linkedin: "linkedin.com",
  infojobs: "infojobs.net",
  indeed: "indeed.com",
  // What RefCheck runs on (shown on the sign-in page).
  claude: "claude.ai",
  elevenlabs: "elevenlabs.io",
  supabase: "supabase.com",
  nova: "novatalent.com",
  nextjs: "nextjs.org",
};

const url = (dominio: string) => `https://www.google.com/s2/favicons?domain=${dominio}&sz=64`;

// The first logo on a page fetches them all, once, so picking another platform shows its logo at once
// instead of the previous one until the network answers.
let precargados = false;
function precargar() {
  if (precargados || typeof window === "undefined") return;
  precargados = true;
  for (const d of Object.values(DOMINIOS)) new Image().src = url(d);
}

export function PlatformLogo({ id, nombre, apagado, tam = 20 }: { id: string; nombre: string; apagado?: boolean; tam?: number }) {
  const [fallo, setFallo] = useState<string | null>(null);
  useEffect(precargar, []);
  const dominio = DOMINIOS[id];
  const tono = apagado ? "opacity-40 grayscale" : "";
  if (!dominio || fallo === id)
    return (
      <span
        aria-hidden
        style={{ width: tam, height: tam }}
        className={`flex shrink-0 items-center justify-center rounded bg-rule text-[11px] font-semibold text-muted ${tono}`}
      >
        {nombre.charAt(0)}
      </span>
    );
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a 20px icon from another site; next/image adds nothing here
    <img
      // A new element per platform: the old logo never lingers while the new one loads.
      key={id}
      src={url(dominio)}
      alt=""
      width={tam}
      height={tam}
      onError={() => setFallo(id)}
      // The image may have failed before React attached onError (server-rendered page, offline).
      ref={(el) => {
        if (el?.complete && el.naturalWidth === 0) setFallo(id);
      }}
      style={{ width: tam, height: tam }}
      className={`shrink-0 rounded ${tono}`}
    />
  );
}
