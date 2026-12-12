// The page behind the link in the e-mail a witness receives: a short conversation with an assistant about
// one line of a candidate's CV. Public: the witness has no account.
import type { Metadata } from "next";
import { Suspense } from "react";
import { conversacionDe } from "@/lib/candidate-area";
import { Fuera } from "@/components/fc/brand";
import { WitnessChat } from "@/components/fc/WitnessChat";
import { WitnessVoice } from "@/components/fc/WitnessVoice";
import { hayVoz } from "@/lib/elevenlabs";

export const metadata: Metadata = { title: "A question about a former colleague · Fast check" };

async function Contenido({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const c = await conversacionDe(token);
  return (
    <Fuera quien={`Invited as ${c.testigo}`}>
      {/* By voice when the ElevenLabs agent is configured; otherwise the scripted text conversation. */}
      {hayVoz ? <WitnessVoice conversacion={c} token={token} /> : <WitnessChat conversacion={c} />}
    </Fuera>
  );
}

export default function Testigo({ params }: { params: Promise<{ token: string }> }) {
  return (
    <Suspense>
      <Contenido params={params} />
    </Suspense>
  );
}
