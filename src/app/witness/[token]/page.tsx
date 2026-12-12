// The page behind the link in the e-mail a witness receives: a short conversation with an assistant about
// one line of a candidate's CV. Public: the witness has no account.
import type { Metadata } from "next";
import { Suspense } from "react";
import { Fuera } from "@/components/fc/brand";
import { WitnessChat } from "@/components/fc/WitnessChat";
import { WitnessVoice } from "@/components/fc/WitnessVoice";
import { hayVoz } from "@/lib/elevenlabs";
import { conversacionTestigo } from "@/lib/testigo";

export const metadata: Metadata = { title: "A question about a former colleague · Fast check" };

async function Contenido({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  // A signed link opens that referee's real conversation (lib/testigo.ts); any other token, the demo one.
  const c = await conversacionTestigo(token);
  if (!c)
    return (
      <Fuera>
        <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-3 px-5 py-12">
          <h1 className="text-[22px] font-semibold tracking-[-0.02em]">This link is no longer valid</h1>
          <p className="text-[15px] text-muted">The questions it was for were withdrawn or replaced. Nothing else is needed from you. Thank you!</p>
        </main>
      </Fuera>
    );
  // With the ElevenLabs agent configured it is a call, on a screen of its own; otherwise the scripted text conversation.
  if (hayVoz)
    return (
      <div className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-ink">
        <WitnessVoice conversacion={c} token={token} />
      </div>
    );
  return (
    <Fuera quien={`Invited as ${c.testigo}`}>
      <WitnessChat conversacion={c} token={token} />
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
