// GET  /api/positions — every position with its candidates.
// POST /api/positions — create positions: { posiciones: [{ titulo, departamento, ubicacion, descripcion, url, requisitos? }], fuente }
import { anadirPlataformas } from "@/lib/company";
import { almacenCompartido } from "@/lib/kv";
import { listar, modificar } from "@/lib/store";
import { nuevoId, type FuentePosicion, type Posicion, type Publicacion, type Requisito } from "@/lib/positions";
import { ErrorUsuario, respuestaError } from "@/lib/server";

export async function GET() {
  // `compartido`: whether the browser should trust this list alone or add its own copy (copy.ts).
  return Response.json({ posiciones: await listar(), compartido: almacenCompartido });
}

interface Entrada {
  titulo?: string;
  departamento?: string | null;
  ubicacion?: string | null;
  descripcion?: string;
  url?: string | null;
  requisitos?: Omit<Requisito, "id">[];
  enfoque?: string | null;
  documento?: string | null;
  /** Platforms where this posting is published (import from several). The first one is its source. */
  publicadaEn?: Publicacion[];
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { posiciones?: Entrada[]; fuente?: FuentePosicion };
    const entradas = (body.posiciones ?? []).filter((e) => e.titulo?.trim());
    if (!entradas.length) throw new ErrorUsuario("The job title is missing.");
    const ahora = new Date().toISOString();
    const nuevas: Posicion[] = entradas.map((e) => ({
      id: nuevoId(),
      titulo: e.titulo!.trim(),
      departamento: e.departamento?.trim() || null,
      ubicacion: e.ubicacion?.trim() || null,
      fuente: e.publicadaEn?.[0]?.plataforma ?? body.fuente ?? "manual",
      ...(e.publicadaEn?.length ? { publicadaEn: e.publicadaEn } : {}),
      url: e.url ?? null,
      descripcion: e.descripcion?.trim() ?? "",
      requisitos: (e.requisitos ?? []).map((r) => ({ ...r, id: nuevoId() })),
      enfoque: e.enfoque ?? null,
      // Imported postings come with a description: their requirements are read right after.
      requisitosEstado: e.requisitos?.length ? "listo" : e.descripcion?.trim() ? "leyendo" : "sin_leer",
      documentos: e.documento ? [e.documento] : [],
      candidatos: [],
      creada: ahora,
    }));
    await modificar((ps) => {
      ps.unshift(...nuevas);
    });
    // Postings imported from a platform mean the company uses it.
    await anadirPlataformas(nuevas.flatMap((p) => (p.publicadaEn ?? []).map((x) => x.plataforma)));
    return Response.json({ posiciones: nuevas });
  } catch (e) {
    return respuestaError(e);
  }
}
