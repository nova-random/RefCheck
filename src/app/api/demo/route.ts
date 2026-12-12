// GET /api/demo — list of dataset people for demo CVs.
// GET /api/demo?id=R001&mentiras=1 — their CV as text + structured claims + the injected lies.
import { construirCv, personasDemo } from "@/lib/demo";
import { hayClave } from "@/lib/claude";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const id = url.searchParams.get("id");
  if (!id) return Response.json({ personas: personasDemo(), hayClave: hayClave() });
  const cv = construirCv(id, url.searchParams.get("mentiras") === "1");
  if (!cv) return Response.json({ error: "That person doesn't exist." }, { status: 404 });
  return Response.json(cv);
}
