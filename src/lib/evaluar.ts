// Evaluates each atomic claim of a CV against the HR record of the company (when it answered)
// and against the deterministic check. No network: the achievement judge is injected.
import type { Check, Source, Status } from "../app/candidate-profile/data";
import { trocear, type Afirmacion, type TipoAfirmacion } from "./afirmaciones";
import { aMeses, rangoPuesto, verificar } from "./checks";
import { buscarEmpresa, normalizar, personaPorId } from "./data";
import { empleadoEn, periodoPara, registroDe, type EmpleadoRegistro, type PeriodoRegistro } from "./registros";
import type { Codigo, CvClaims, Hallazgo } from "./types";

export type CheckVerificado = Check & { tipo: TipoAfirmacion; etapa: number | null };

export interface VeredictoLogro {
  status: Status;
  found: string | null;
  confidence: number;
}

export type JuezLogros = (
  logros: { id: string; texto: string }[],
  registrados: { empresa: string; descripcion: string; papel: string }[],
) => Promise<Record<string, VeredictoLogro>>;

export interface PerfilVerificado {
  candidato: { nombre: string; titular: string | null; ciudad: string | null; persona_id: string | null };
  checks: CheckVerificado[];
}

const HOY = "2026-12"; // a null end date means "still there"

const periodoTexto = (p: PeriodoRegistro) => `${p.fecha_alta} – ${p.fecha_baja ?? "actualidad"}`;

const fuenteRegistro = (empresa: string, p: PeriodoRegistro): Source => ({
  kind: "Employment record",
  name: `${empresa} — registro de RR. HH.`,
  detail: `${p.puesto_oficial} (${periodoTexto(p)})`,
});

const fuenteHistorial = (h: Hallazgo): Source => ({
  kind: "Network overlap",
  name: "Historial en la red de Nova",
  detail: h.detalle,
});

interface Resultado {
  status: Status;
  found: string | null;
  confidence: number;
  method: string[];
  sources: Source[];
}

export async function evaluarCv(
  claims: CvClaims,
  opciones: { personaId?: string | null; juez?: JuezLogros } = {},
): Promise<PerfilVerificado> {
  const resultado = verificar(claims, opciones.personaId);
  const personaId = resultado.candidato?.persona_id ?? null;
  const hallazgo = (etapa: number | null, ...codigos: Codigo[]) =>
    resultado.hallazgos.find((h) => h.etapa === etapa && codigos.includes(h.codigo));

  // Per stage: the company, the employee record and the period that matches the stage.
  const etapas = claims.experiencias.map((x) => {
    const empresa = buscarEmpresa(x.empresa);
    const empleado = empresa && personaId ? empleadoEn(empresa.empresa_id, personaId) : null;
    const periodo = empleado ? periodoPara(empleado, x.inicio, x.fin) : null;
    return { empresa, empleado, periodo };
  });

  const empleados = new Map<string, { nombre: string; empleado: EmpleadoRegistro }>();
  etapas.forEach((e) => {
    if (e.empleado) empleados.set(e.empleado.empleado_id, { nombre: e.empresa!.nombre, empleado: e.empleado });
  });
  const registrados = [...empleados.values()].flatMap(({ nombre, empleado }) =>
    (empleado.logros_registrados ?? []).map((l) => ({ empresa: nombre, descripcion: l.descripcion, papel: l.papel })),
  );

  const afirmaciones = trocear(claims);
  const logros = afirmaciones.filter((a) => a.tipo === "logro");
  let veredictos: Record<string, VeredictoLogro> = {};
  if (logros.length > 0 && registrados.length > 0 && opciones.juez) {
    try {
      veredictos = await opciones.juez(
        logros.map((a) => ({ id: a.id, texto: a.claimed })),
        registrados,
      );
    } catch (error) {
      // A judge failure must not break the profile: achievements fall back to unverified.
      console.error("El juez de logros ha fallado:", error);
    }
  }

  const evaluar = (a: Afirmacion): Resultado => {
    const sinDato = (method: string[]): Resultado => ({ status: "unverified", found: null, confidence: 0, method, sources: [] });
    if (a.tipo === "logro") {
      if (registrados.length === 0 || !opciones.juez) {
        return sinDato(["Buscamos logros registrados por las empresas del candidato.", "No hay ninguno con el que compararlo."]);
      }
      const v = veredictos[a.id];
      if (!v) return sinDato(["Se comparó con los logros registrados por las empresas.", "El juez no devolvió veredicto para este logro."]);
      const empresasConLogros = [...empleados.values()].filter((x) => (x.empleado.logros_registrados ?? []).length > 0);
      return {
        status: v.status,
        found: v.found,
        confidence: v.confidence,
        method: ["Se comparó el logro con los logros registrados por las empresas donde trabajó.", "Veredicto del juez de logros."],
        sources: empresasConLogros.map(({ nombre, empleado }) => ({
          kind: "Employment record" as const,
          name: `${nombre} — registro de RR. HH.`,
          detail: empleado.logros_registrados.map((l) => l.descripcion).join(" · "),
        })),
      };
    }

    if (a.tipo === "anos") {
      const h = resultado.hallazgos.find((x) => x.codigo === "ANOS_INFLADOS");
      if (h) {
        const alerta = resultado.hallazgos.some((x) => x.codigo === "ANOS_INFLADOS" && x.nivel === "alerta");
        return {
          status: alerta ? "false" : "partial",
          found: h.detalle,
          confidence: alerta ? 85 : 70,
          method: ["Se comparan los años declarados con la primera etapa del CV y, si hay candidato, con su perfil de Nova."],
          sources: [{ kind: "Network overlap", name: "Historial en la red de Nova", detail: h.detalle }],
        };
      }
      if (personaId) {
        const reg = personaPorId.get(personaId)?.anos_experiencia_total;
        return {
          status: "verified",
          found: reg != null ? `Años de experiencia registrados: ${reg}` : null,
          confidence: 80,
          method: ["Se comparan los años declarados con la trayectoria del CV y con el perfil de Nova.", "No hay diferencias relevantes."],
          sources: [{ kind: "Network overlap", name: "Historial en la red de Nova", detail: reg != null ? `${reg} años registrados` : "Perfil identificado" }],
        };
      }
      return sinDato(["Sin candidato identificado no hay perfil de Nova con el que comparar los años."]);
    }

    if (a.tipo === "formacion") {
      const n = normalizar(a.claimed);
      const titulo = [...empleados.values()]
        .flatMap(({ empleado }) => empleado.titulacion_acreditada ?? [])
        .find((t) => {
          const tn = normalizar(t);
          return tn !== "" && n !== "" && (tn.includes(n) || n.includes(tn));
        });
      if (titulo) {
        return {
          status: "verified",
          found: `Titulación acreditada: ${titulo}`,
          confidence: 90,
          method: ["Se buscó la titulación entre las acreditadas en los registros de RR. HH. de sus empresas."],
          sources: [{ kind: "Employment record", name: "Registros de RR. HH. de sus empresas", detail: titulo }],
        };
      }
      return sinDato(["Se buscó la titulación entre las acreditadas por sus empresas: no consta."]);
    }

    // Stage claims.
    const i = a.etapa!;
    const x = claims.experiencias[i];
    const { empresa, periodo } = etapas[i];
    const nombreEmp = empresa?.nombre ?? x.empresa;

    if (a.tipo === "empresa") {
      if (periodo) {
        return {
          status: "verified",
          found: `Registro de RR. HH.: ${periodo.puesto_oficial} (${periodoTexto(periodo)})`,
          confidence: 95,
          method: [`Se identificó a la persona y se buscó su ficha en el registro de ${nombreEmp}.`, "Hay un periodo que coincide con las fechas del CV."],
          sources: [fuenteRegistro(nombreEmp, periodo)],
        };
      }
      const conf = hallazgo(i, "ETAPA_CONFIRMADA");
      if (conf) {
        return {
          status: "verified",
          found: conf.detalle,
          confidence: 85,
          method: ["Se comparó la etapa con el historial del candidato en la red de Nova.", "El historial la confirma."],
          sources: [fuenteHistorial(conf)],
        };
      }
      const exacta = !!empresa && normalizar(x.empresa) === normalizar(empresa.nombre);
      if (empresa && exacta && personaId && registroDe(empresa.empresa_id) && !etapas[i].empleado) {
        const nombreReg = empresa.nombre;
        const found = `No consta en el registro de RR. HH. de ${nombreReg}`;
        return {
          status: "false",
          found,
          confidence: 90,
          method: [`Se buscó a la persona en el registro de RR. HH. de ${nombreReg}.`, "La empresa respondió y no figura como empleada."],
          sources: [{ kind: "Employment record", name: `${nombreReg} — registro de RR. HH.`, detail: found }],
        };
      }
      const ausente = empresa && exacta && personaId ? hallazgo(i, "ETAPA_NO_EN_HISTORIAL") : undefined;
      if (ausente) {
        return {
          status: "false",
          found: "La etapa no aparece en su historial",
          confidence: 75,
          method: ["Se comparó la etapa con el historial del candidato en la red de Nova.", "La etapa no aparece."],
          sources: [fuenteHistorial(ausente)],
        };
      }
      if (empresa) {
        return {
          status: "unverified",
          found: `La empresa existe: ${empresa.nombre} (${empresa.ciudad})`,
          confidence: 40,
          method: ["La empresa consta en el registro de empresas.", "Eso no prueba que el candidato trabajara allí."],
          sources: [{ kind: "Public registry", name: "Registro de empresas de Nova", detail: `${empresa.nombre}: ${empresa.descripcion}` }],
        };
      }
      const no = hallazgo(i, "EMPRESA_NO_ENCONTRADA");
      if (no && personaId) {
        return {
          status: "false",
          found: no.detalle,
          confidence: 85,
          method: ["Se buscó la empresa en el registro de empresas y en el historial del candidato.", "No aparece en ninguno."],
          sources: [{ kind: "Public registry", name: "Registro de empresas de Nova", detail: no.detalle }],
        };
      }
      if (no) {
        return {
          status: "unverified",
          found: null,
          confidence: 30,
          method: ["Se buscó la empresa en el registro de empresas: no aparece.", "Sin candidato identificado no se puede afirmar que sea falsa."],
          sources: [],
        };
      }
      return sinDato(["No hay registro de la empresa con el que comparar."]);
    }

    if (a.tipo === "puesto") {
      if (periodo) {
        const d = rangoPuesto(x.puesto) - rangoPuesto(periodo.puesto_oficial);
        const found = `Puesto oficial: ${periodo.puesto_oficial} (${periodoTexto(periodo)})`;
        const igual = normalizar(x.puesto) === normalizar(periodo.puesto_oficial);
        const [status, confidence]: [Status, number] = igual || d <= 0 ? ["verified", 95] : d === 1 ? ["partial", 75] : ["false", 90];
        return {
          status,
          found,
          confidence,
          method: [`Se comparó el puesto del CV con el del registro de ${nombreEmp}.`, igual || d <= 0 ? "Coincide o no supera al oficial." : `El CV queda ${d} escalón(es) por encima del oficial.`],
          sources: [fuenteRegistro(nombreEmp, periodo)],
        };
      }
      const inf = hallazgo(i, "TITULO_INFLADO");
      if (inf) {
        const alerta = inf.nivel === "alerta";
        return {
          status: alerta ? "false" : "partial",
          found: inf.detalle,
          confidence: alerta ? 85 : 70,
          method: ["Se comparó el puesto con el historial del candidato en la red de Nova.", "El CV lo presenta por encima del registrado."],
          sources: [fuenteHistorial(inf)],
        };
      }
      const conf = hallazgo(i, "ETAPA_CONFIRMADA");
      if (conf) {
        return {
          status: "verified",
          found: conf.detalle,
          confidence: 85,
          method: ["Se comparó la etapa con el historial del candidato en la red de Nova.", "El historial la confirma."],
          sources: [fuenteHistorial(conf)],
        };
      }
      return sinDato(["No hay registro de la empresa ni historial del candidato con el que comparar el puesto."]);
    }

    // fechas
    if (periodo) {
      // Compare against the combined span of the periods overlapping the CV entry (several roles in one entry).
      const ini = aMeses(x.inicio);
      const fin = aMeses(x.fin ?? HOY)!;
      const solapan = etapas[i].empleado!.periodos.filter(
        (p) => Math.min(fin, aMeses(p.fecha_baja ?? HOY)!) - Math.max(ini ?? -Infinity, aMeses(p.fecha_alta)!) >= 0,
      );
      const alta = Math.min(...solapan.map((p) => aMeses(p.fecha_alta)!), aMeses(periodo.fecha_alta)!);
      const baja = Math.max(...solapan.map((p) => aMeses(p.fecha_baja ?? HOY)!), aMeses(periodo.fecha_baja ?? HOY)!);
      // A CV that only gives years (January start / December end) is compared by year.
      const termina = (ym: string, mes: string) => ym.trim().endsWith(`-${mes}`);
      const dIni =
        ini === null ? 0
        : termina(x.inicio, "01") ? 12 * Math.abs(Math.floor(ini / 12) - Math.floor(alta / 12))
        : Math.abs(ini - alta);
      const dFin =
        x.fin && termina(x.fin, "12") ? 12 * Math.abs(Math.floor(fin / 12) - Math.floor(baja / 12))
        : Math.abs(fin - baja);
      const d = Math.max(dIni, dFin);
      const [status, confidence]: [Status, number] = d <= 3 ? ["verified", 95] : d <= 9 ? ["partial", 75] : ["false", 90];
      return {
        status,
        found: `Fechas oficiales: ${periodoTexto(periodo)}`,
        confidence,
        method: [`Se compararon las fechas del CV con las del registro de ${nombreEmp}.`, `La mayor diferencia es de ${d} meses.`],
        sources: [fuenteRegistro(nombreEmp, periodo)],
      };
    }
    const dist = hallazgo(i, "FECHAS_DISTINTAS", "SIGUE_ACTUAL_FALSO");
    if (dist) {
      const alerta = resultado.hallazgos.some((h) => h.etapa === i && (h.codigo === "FECHAS_DISTINTAS" || h.codigo === "SIGUE_ACTUAL_FALSO") && h.nivel === "alerta");
      return {
        status: alerta ? "false" : "partial",
        found: dist.detalle,
        confidence: alerta ? 85 : 70,
        method: ["Se compararon las fechas con el historial del candidato en la red de Nova.", "No coinciden."],
        sources: [fuenteHistorial(dist)],
      };
    }
    const conf = hallazgo(i, "ETAPA_CONFIRMADA");
    if (conf) {
      return {
        status: "verified",
        found: conf.detalle,
        confidence: 85,
        method: ["Se compararon las fechas con el historial del candidato en la red de Nova.", "Coinciden."],
        sources: [fuenteHistorial(conf)],
      };
    }
    return sinDato(["No hay registro de la empresa ni historial del candidato con el que comparar las fechas."]);
  };

  const checks: CheckVerificado[] = afirmaciones.map((a) => {
    const r = evaluar(a);
    let question: string | undefined;
    if (r.status !== "verified") {
      const cita = (a.tipo === "puesto" || a.tipo === "fechas") && (r.status === "false" || r.status === "partial") && r.found;
      question = cita
        ? r.found!.startsWith("El CV dice")
          ? `${r.found} ¿Qué explica la diferencia con tu CV?`
          : `El registro dice ${r.found}. ¿Qué explica la diferencia con tu CV?`
        : `¿Puedes contarme más sobre: ${a.label}?`;
    }
    return {
      id: a.id,
      label: a.label,
      status: r.status,
      claimed: a.claimed,
      found: r.found,
      confidence: r.confidence,
      method: r.method,
      sources: r.sources,
      ...(question ? { question } : {}),
      tipo: a.tipo,
      etapa: a.etapa,
    };
  });

  return {
    candidato: { nombre: claims.nombre, titular: claims.titular, ciudad: claims.ciudad, persona_id: personaId },
    checks,
  };
}
