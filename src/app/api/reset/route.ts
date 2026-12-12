// POST /api/reset — puts the example positions back (before a demo).
import { restablecer } from "@/lib/store";

export async function POST() {
  return Response.json({ posiciones: await restablecer() });
}
