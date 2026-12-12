// POST /api/restablecer — puts the example positions back (before a demo).
import { restablecer } from "@/lib/almacen";

export async function POST() {
  return Response.json({ posiciones: await restablecer() });
}
