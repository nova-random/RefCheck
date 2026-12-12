// Deterministic checks: what the CV claims vs. what Nova's data says.
// No LLM here, so every finding points at the dataset rows behind it.
import {
  buscarEmpresa,
  historialPorEmpresa,
  historialPorPersona,
  normalizar,
  personaPorId,
  personas,
  vecinos,
  type Etapa,
} from "./data";
import type {
  Candidato,
  CvClaims,
  EtapaResultado,
  Hallazgo,
  Referente,
  ResultadoCheck,
} from "./types";

/** "Today" for open-ended stages. */
const HOY = "2026-12";

export function aMeses(ym: string | null | undefined): number | null {
  if (!ym) return null;
  const m = /^(\d{4})-(\d{2})$/.exec(ym.trim());
  if (!m) return null;
  return Number(m[1]) * 12 + Number(m[2]) - 1;
}
const hoy = aMeses(HOY)!;
const finMeses = (fin: string | null | undefined) => aMeses(fin) ?? hoy;

function solape(a0: number, a1: number, b0: number, b1: number) {
  return Math.min(a1, b1) - Math.max(a0, b0);
}

function rango(ini: string, fin: string | null | undefined) {
  return `${ini || "?"} – ${fin || "actualidad"}`;
}

/**
 * Rough seniority rank of a job title, Spanish or English. 2 = plain professional.
 * Used only to compare two titles of the same person, never to judge a title alone.
 */
export function rangoPuesto(puesto: string): number {
  const p = normalizar(puesto);
  const tiene = (...ks: string[]) => ks.some((k) => new RegExp(`\\b${k}`).test(p));
  if (tiene("ceo", "cto", "cfo", "coo", "cmo", "cpo", "chief", "fundador", "cofundador", "founder", "co founder", "presidente", "socio director", "managing partner", "consejero delegado"))
    return 7;
  if (tiene("director", "head of", "vp", "vice president", "vicepresident")) return 6;
  if (tiene("gerente", "manager", "jefe de departamento", "jefa de departamento")) return 5;
  if (tiene("jefe", "jefa", "lead", "lider", "responsable", "coordinador", "supervisor", "encargad", "principal")) return 4;
  if (tiene("senior", "sr", "especialista", "experto", "experta")) return 3;
  if (tiene("practicas", "becari", "intern", "trainee", "aprendiz", "auxiliar", "ayudante", "operari", "dependient", "camarer")) return 0;
  if (tiene("junior", "jr", "asistente", "assistant")) return 1;
  return 2;
}

const CUENTA_PROPIA = /aut[oó]nom|freelance|cuenta propia|independiente|self.?employed/i;
export const esCuentaPropia = (empresa: string) => CUENTA_PROPIA.test(empresa);
const PARCIAL = /media jornada|part.?time|freelance|colaboraci|aut[oó]nom|cuenta propia|voluntari|fines de semana/i;

/** Same company + dates that overlap by more than half of the shorter stage. */
function emparejarEtapa(
  claimed: { empresa_id: string | null; nombre: string; ini: number | null; fin: number },
  etapas: Etapa[],
): Etapa | null {
  const propia = !claimed.empresa_id && esCuentaPropia(claimed.nombre);
  const candidatas = etapas.filter((e) =>
    claimed.empresa_id
      ? e.empresa_id === claimed.empresa_id
      : propia
        ? !e.empresa_id
        : normalizar(e.empresa) === normalizar(claimed.nombre),
  );
  if (candidatas.length <= 1) return candidatas[0] ?? null;
  // Several stages at the same company: pick the one with the most overlap.
  let mejor = candidatas[0];
  let mejorSolape = -Infinity;
  for (const e of candidatas) {
    const s = solape(claimed.ini ?? 0, claimed.fin, aMeses(e.inicio)!, finMeses(e.fin));
    if (s > mejorSolape) {
      mejor = e;
      mejorSolape = s;
    }
  }
  return mejor;
}

/**
 * Who is this CV about? An explicit id wins; otherwise the dataset person whose
 * fictitious name matches ("Marisol T.") and who shares at least one employer.
 */
export function identificarCandidato(claims: CvClaims, personaId?: string | null): Candidato | null {
  if (personaId && personaPorId.has(personaId)) {
    const p = personaPorId.get(personaId)!;
    return { persona_id: p.id, nombre: p.nombre_ficticio, rol_actual: p.rol_actual, metodo: "Elegido a mano" };
  }
  const n = normalizar(claims.nombre);
  if (!n) return null;
  const idsEmpresasCv = new Set(
    claims.experiencias.map((x) => buscarEmpresa(x.empresa)?.empresa_id).filter(Boolean) as string[],
  );
  const porNombre = personas.filter((p) => {
    const [nombre, inicial] = normalizar(p.nombre_ficticio).split(" ");
    const partes = n.split(" ");
    if (partes[0] !== nombre) return false;
    return !inicial || partes.length === 1 || partes.slice(1).some((x) => x.startsWith(inicial));
  });
  const conEmpresa = porNombre.find((p) =>
    (historialPorPersona.get(p.id) ?? []).some((e) => idsEmpresasCv.has(e.empresa_id)),
  );
  const p = conEmpresa ?? (porNombre.length === 1 ? porNombre[0] : null);
  if (!p) return null;
  return {
    persona_id: p.id,
    nombre: p.nombre_ficticio,
    rol_actual: p.rol_actual,
    metodo: conEmpresa ? "Nombre y al menos una empresa en común" : "Solo por el nombre: confírmalo",
  };
}

/** People from the dataset who were at the same company at the same time, and how to reach them. */
function buscarReferentes(
  empresaId: string,
  ini: number,
  fin: number,
  etapa: number,
  candidatoId: string | null,
): Referente[] {
  const out: Referente[] = [];
  const vistos = new Set<string>();
  for (const e of historialPorEmpresa.get(empresaId) ?? []) {
    if (e.persona_id === candidatoId || vistos.has(e.persona_id)) continue;
    const e0 = aMeses(e.inicio)!;
    const e1 = finMeses(e.fin);
    if (solape(ini, fin, e0, e1) <= 0) continue;
    vistos.add(e.persona_id);
    const p = personaPorId.get(e.persona_id);
    let via: Referente["via"] = "sin_camino";
    let detalle = "No hay camino en la red: contacto en frío";
    if (candidatoId) {
      const directa = vecinos.get(candidatoId)?.get(e.persona_id);
      if (directa) {
        via = "directa";
        detalle = `${directa.tipo_relacion} (${directa.cercania.toLowerCase()}, ¿pedir ayuda? ${directa.confianza_para_pedir_ayuda})`;
      } else {
        for (const [intermedio, r] of vecinos.get(candidatoId) ?? []) {
          if (vecinos.get(intermedio)?.has(e.persona_id)) {
            via = "dos_saltos";
            detalle = `A través de ${personaPorId.get(intermedio)?.nombre_ficticio ?? intermedio} (${r.tipo_relacion.toLowerCase()})`;
            break;
          }
        }
      }
    } else {
      detalle = "Trabajó allí a la vez: el reclutador puede pedirle confirmación";
    }
    out.push({
      persona_id: e.persona_id,
      nombre: p?.nombre_ficticio ?? e.persona_id,
      rol_actual: p?.rol_actual ?? "",
      empresa: e.empresa,
      coincidencia: rango(
        `${Math.floor(Math.max(ini, e0) / 12)}-${String((Math.max(ini, e0) % 12) + 1).padStart(2, "0")}`,
        Math.min(fin, e1) >= hoy
          ? null
          : `${Math.floor(Math.min(fin, e1) / 12)}-${String((Math.min(fin, e1) % 12) + 1).padStart(2, "0")}`,
      ),
      via,
      detalle_via: detalle,
      etapa,
    });
  }
  const orden = { directa: 0, dos_saltos: 1, sin_camino: 2 };
  return out.sort((a, b) => orden[a.via] - orden[b.via]);
}

/**
 * @param sinIdentificar treat the CV as coming from someone outside the network
 *   (no own history to compare against): used by the eval to measure that case.
 */
export function verificar(claims: CvClaims, personaId?: string | null, sinIdentificar = false): ResultadoCheck {
  const hallazgos: Hallazgo[] = [];
  const candidato = sinIdentificar ? null : identificarCandidato(claims, personaId);
  const historialCand = candidato ? historialPorPersona.get(candidato.persona_id) ?? [] : [];
  const usadas = new Set<Etapa>();
  const etapas: EtapaResultado[] = [];
  const referentes: Referente[] = [];

  claims.experiencias.forEach((x, i) => {
    const ini = aMeses(x.inicio);
    const fin = finMeses(x.fin);
    const empresa = buscarEmpresa(x.empresa);
    const quien = `${x.puesto} en ${x.empresa}`;
    let estado: EtapaResultado["estado"] = "no_verificable";

    if (ini === null) {
      hallazgos.push({
        codigo: "SIN_FECHAS",
        nivel: "aviso",
        titulo: "Etapa sin fechas",
        detalle: `${quien} no indica cuándo empezó.`,
        etapa: i,
        evidencia: [],
      });
    } else if (ini > fin || ini > hoy) {
      hallazgos.push({
        codigo: "FECHAS_IMPOSIBLES",
        nivel: "alerta",
        titulo: "Fechas imposibles",
        detalle: `${quien}: ${rango(x.inicio, x.fin)} termina antes de empezar o empieza en el futuro.`,
        etapa: i,
        evidencia: [],
      });
    }

    if (empresa) {
      hallazgos.push({
        codigo: "EMPRESA_VERIFICADA",
        nivel: "ok",
        titulo: "La empresa existe",
        detalle: `${empresa.nombre}: ${empresa.descripcion.toLowerCase()} (${empresa.tamano}, ${empresa.ciudad}).`,
        etapa: i,
        evidencia: [`empresas ${empresa.empresa_id}`],
      });
    } else if (!esCuentaPropia(x.empresa)) {
      hallazgos.push({
        codigo: "EMPRESA_NO_ENCONTRADA",
        nivel: candidato ? "alerta" : "aviso",
        titulo: "Empresa no encontrada",
        detalle: `"${x.empresa}" no está en el registro de empresas${candidato ? " ni en el historial del candidato" : ""}.`,
        etapa: i,
        evidencia: [],
      });
    }

    // Compare with the candidate's own recorded history.
    if (candidato) {
      const real = emparejarEtapa(
        { empresa_id: empresa?.empresa_id ?? null, nombre: x.empresa, ini, fin },
        historialCand.filter((e) => !usadas.has(e)),
      );
      if (real) {
        usadas.add(real);
        const ref = `historial ${real.persona_id}#${real.orden}`;
        const r0 = aMeses(real.inicio)!;
        const r1 = finMeses(real.fin);
        let contradicha = false;

        const salto = rangoPuesto(x.puesto) - rangoPuesto(real.puesto);
        if (salto >= 1) {
          contradicha ||= salto >= 2;
          hallazgos.push({
            codigo: "TITULO_INFLADO",
            nivel: salto >= 2 ? "alerta" : "aviso",
            titulo: "Puesto por encima del registrado",
            detalle: `El CV dice "${x.puesto}"; el historial dice "${real.puesto}".`,
            etapa: i,
            evidencia: [ref],
          });
        }

        const dIni = ini === null ? 0 : Math.abs(ini - r0);
        const dFin = Math.abs(fin - r1);
        if (Math.max(dIni, dFin) > 3) {
          contradicha ||= Math.max(dIni, dFin) > 9;
          hallazgos.push({
            codigo: "FECHAS_DISTINTAS",
            nivel: Math.max(dIni, dFin) > 9 ? "alerta" : "aviso",
            titulo: "Fechas distintas a las registradas",
            detalle: `El CV dice ${rango(x.inicio, x.fin)}; el historial dice ${rango(real.inicio, real.fin)} (${Math.max(dIni, dFin)} meses de diferencia).`,
            etapa: i,
            evidencia: [ref],
          });
        }

        if (!x.fin && real.fin && hoy - r1 > 2) {
          contradicha = true;
          hallazgos.push({
            codigo: "SIGUE_ACTUAL_FALSO",
            nivel: "alerta",
            titulo: "Dice que sigue, pero salió",
            detalle: `El CV lo presenta como trabajo actual; el historial dice que terminó en ${real.fin}.`,
            etapa: i,
            evidencia: [ref],
          });
        }

        if (!contradicha) {
          hallazgos.push({
            codigo: "ETAPA_CONFIRMADA",
            nivel: "ok",
            titulo: "Etapa confirmada por su historial",
            detalle: `${real.puesto} en ${real.empresa}, ${rango(real.inicio, real.fin)}.`,
            etapa: i,
            evidencia: [ref],
          });
        }
        estado = contradicha ? "contradicha" : "confirmada";
      } else {
        hallazgos.push({
          codigo: "ETAPA_NO_EN_HISTORIAL",
          nivel: empresa ? "aviso" : "alerta",
          titulo: "Etapa que no consta",
          detalle: `${quien} no aparece en el historial registrado del candidato.`,
          etapa: i,
          evidencia: [`historial ${candidato.persona_id}`],
        });
        estado = "contradicha";
      }
    }

    const refs =
      empresa && ini !== null ? buscarReferentes(empresa.empresa_id, ini, fin, i, candidato?.persona_id ?? null) : [];
    referentes.push(...refs);
    if (estado === "no_verificable" && refs.length > 0) estado = "corroborable";
    etapas.push({
      etapa: i,
      empresa_id: empresa?.empresa_id ?? null,
      empresa_registro: empresa?.nombre ?? null,
      estado,
      referentes: refs.length,
    });
  });

  // Stages the candidate left out: normal, but worth knowing.
  for (const e of historialCand) {
    if (usadas.has(e)) continue;
    hallazgos.push({
      codigo: "ETAPA_OMITIDA",
      nivel: "info",
      titulo: "Etapa registrada que el CV no menciona",
      detalle: `${e.puesto} en ${e.empresa}, ${rango(e.inicio, e.fin)}.`,
      etapa: null,
      evidencia: [`historial ${e.persona_id}#${e.orden}`],
    });
  }

  // Timeline as a whole.
  const ordenadas = claims.experiencias
    .map((x, i) => ({ x, i, ini: aMeses(x.inicio), fin: finMeses(x.fin) }))
    .filter((t) => t.ini !== null)
    .sort((a, b) => a.ini! - b.ini!);

  for (let a = 0; a < ordenadas.length; a++) {
    for (let b = a + 1; b < ordenadas.length; b++) {
      const s = solape(ordenadas[a].ini!, ordenadas[a].fin, ordenadas[b].ini!, ordenadas[b].fin);
      if (s > 3) {
        const [ea, eb] = [ordenadas[a].x, ordenadas[b].x];
        const parcial = [ea, eb].some((x) => PARCIAL.test(`${x.empresa} ${x.puesto}`));
        hallazgos.push({
          codigo: "SOLAPAMIENTO",
          nivel: parcial ? "info" : "aviso",
          titulo: "Dos trabajos a la vez",
          detalle: `${ordenadas[a].x.empresa} y ${ordenadas[b].x.empresa} se solapan ${s} meses. Puede ser legítimo (media jornada, freelance): pregúntalo.`,
          etapa: ordenadas[b].i,
          evidencia: [],
        });
      }
    }
  }

  for (let k = 1; k < ordenadas.length; k++) {
    const prev = ordenadas[k - 1];
    const cur = ordenadas[k];
    const hueco = cur.ini! - prev.fin;
    if (hueco > 12) {
      hallazgos.push({
        codigo: "HUECO",
        nivel: "info",
        titulo: "Hueco en la trayectoria",
        detalle: `${hueco} meses entre ${prev.x.empresa} y ${cur.x.empresa}.`,
        etapa: cur.i,
        evidencia: [],
      });
    }
    const subida = rangoPuesto(cur.x.puesto) - rangoPuesto(prev.x.puesto);
    const meses = cur.ini! - prev.ini!;
    if (subida >= 3 && meses < 24) {
      hallazgos.push({
        codigo: "SALTO_SENIORITY",
        nivel: "aviso",
        titulo: "Ascenso muy rápido",
        detalle: `De "${prev.x.puesto}" a "${cur.x.puesto}" en ${meses} meses.`,
        etapa: cur.i,
        evidencia: [],
      });
    }
  }

  if (claims.anos_experiencia_declarados != null && ordenadas.length > 0) {
    const tramo = (hoy - ordenadas[0].ini!) / 12;
    const declarados = claims.anos_experiencia_declarados;
    if (declarados > tramo + 1) {
      hallazgos.push({
        codigo: "ANOS_INFLADOS",
        nivel: declarados > tramo + 2 ? "alerta" : "aviso",
        titulo: "Más años de experiencia que de trayectoria",
        detalle: `Declara ${declarados} años, pero su primera etapa empieza hace ${tramo.toFixed(1)}.`,
        etapa: null,
        evidencia: [],
      });
    }
    if (candidato) {
      const registrados = personaPorId.get(candidato.persona_id)!.anos_experiencia_total;
      if (declarados > registrados + 1) {
        hallazgos.push({
          codigo: "ANOS_INFLADOS",
          nivel: "alerta",
          titulo: "Más años de los que declaró a Nova",
          detalle: `El CV dice ${declarados} años; en su perfil de Nova dijo ${registrados}.`,
          etapa: null,
          evidencia: [`respuestas ${candidato.persona_id}.anos_experiencia_total`],
        });
      }
    }
  }

  const peso = { ok: 0, info: 0, aviso: 7, alerta: 20 };
  // One stage costs at most its worst finding, so one lie seen two ways is not punished twice.
  const peorPorEtapa = new Map<number, number>();
  let penalizacion = 0;
  for (const h of hallazgos) {
    if (h.etapa === null) penalizacion += peso[h.nivel];
    else peorPorEtapa.set(h.etapa, Math.max(peorPorEtapa.get(h.etapa) ?? 0, peso[h.nivel]));
  }
  for (const p of peorPorEtapa.values()) penalizacion += p;
  const puntuacion = Math.max(0, 100 - penalizacion);
  const veredicto = puntuacion >= 80 ? "Consistente" : puntuacion >= 50 ? "Revisar" : "Alto riesgo";
  const ordenNivel = { alerta: 0, aviso: 1, info: 2, ok: 3 };
  hallazgos.sort((a, b) => ordenNivel[a.nivel] - ordenNivel[b.nivel]);

  return { candidato, puntuacion, veredicto, hallazgos, etapas, referentes };
}

