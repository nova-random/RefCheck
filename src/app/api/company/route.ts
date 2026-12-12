// GET /api/company: the company using Fast check and the platforms it chose when signing up.
import { empresa } from "@/lib/company";
import { respuestaError } from "@/lib/server";

export async function GET() {
  try {
    return Response.json({ empresa: await empresa() });
  } catch (e) {
    return respuestaError(e);
  }
}
