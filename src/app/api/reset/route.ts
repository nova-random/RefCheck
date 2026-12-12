// POST /api/reset — puts the example positions and the company's platforms back (before a demo).
import { restablecerEmpresa } from "@/lib/company";
import { restablecer } from "@/lib/store";

export async function POST() {
  const [posiciones, empresa] = await Promise.all([restablecer(), restablecerEmpresa()]);
  return Response.json({ posiciones, empresa });
}
