// Evaluates each atomic claim of a CV against the HR record of the company (when it answered)
// and against the deterministic check. No network: the achievement judge is injected.
import type { Check, Source, Status } from "../app/candidate-profile/data";
import { trocear, type Afirmacion, type TipoAfirmacion } from "./afirmaciones";
import { aMeses, rangoPuesto, verificar } from "./checks";
import { empresaDeEtapa, normalizar, personaPorId } from "./data";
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

const periodoTexto = (p: PeriodoRegistro) => `${p.fecha_alta} – ${p.fecha_baja ?? "present"}`;

const fuenteRegistro = (empresa: string, p: PeriodoRegistro): Source => ({
  kind: "Employment record",
  name: `${empresa} — HR record`,
  detail: `${p.puesto_oficial} (${periodoTexto(p)})`,
});

const fuenteHistorial = (h: Hallazgo): Source => ({
  kind: "Network overlap",
  name: "Nova network history",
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
    const empresa = empresaDeEtapa(x, personaId);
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
        return sinDato(["Looked for achievements recorded by the candidate's employers.", "There are none to compare it with."]);
      }
      const v = veredictos[a.id];
      if (!v) return sinDato(["Compared with the achievements recorded by their employers.", "The achievement judge returned no verdict for this one."]);
      const empresasConLogros = [...empleados.values()].filter((x) => (x.empleado.logros_registrados ?? []).length > 0);
      return {
        status: v.status,
        found: v.found,
        confidence: v.confidence,
        method: ["Compared the achievement with those recorded by the companies where they worked.", "Verdict from the achievement judge (Claude)."],
        sources: empresasConLogros.map(({ nombre, empleado }) => ({
          kind: "Employment record" as const,
          name: `${nombre} — HR record`,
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
          method: ["Compared the claimed years with the first CV stage and, when identified, with their Nova profile."],
          sources: [{ kind: "Network overlap", name: "Nova network history", detail: h.detalle }],
        };
      }
      if (personaId) {
        const reg = personaPorId.get(personaId)?.anos_experiencia_total;
        return {
          status: "verified",
          found: reg != null ? `Years of experience on record: ${reg}` : null,
          confidence: 80,
          method: ["Compared the claimed years with the CV timeline and their Nova profile.", "No relevant difference."],
          sources: [{ kind: "Network overlap", name: "Nova network history", detail: reg != null ? `${reg} years on record` : "Profile identified" }],
        };
      }
      return sinDato(["Without an identified candidate there is no Nova profile to compare the years with."]);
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
          found: `Accredited degree: ${titulo}`,
          confidence: 90,
          method: ["Looked for the degree among those accredited in their employers' HR records."],
          sources: [{ kind: "Employment record", name: "Employers' HR records", detail: titulo }],
        };
      }
      return sinDato(["Looked for the degree among those accredited by their employers: not on record."]);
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
          found: `HR record: ${periodo.puesto_oficial} (${periodoTexto(periodo)})`,
          confidence: 95,
          method: [`Identified the person and looked up their file in ${nombreEmp}'s HR record.`, "A period matches the CV dates."],
          sources: [fuenteRegistro(nombreEmp, periodo)],
        };
      }
      const conf = hallazgo(i, "ETAPA_CONFIRMADA");
      if (conf) {
        return {
          status: "verified",
          found: conf.detalle,
          confidence: 85,
          method: ["Compared the stage with the candidate's history in the Nova network.", "Their history confirms it."],
          sources: [fuenteHistorial(conf)],
        };
      }
      const exacta = !!empresa && normalizar(x.empresa) === normalizar(empresa.nombre);
      if (empresa && exacta && personaId && registroDe(empresa.empresa_id) && !etapas[i].empleado) {
        const nombreReg = empresa.nombre;
        const found = `Not in ${nombreReg}'s HR record`;
        return {
          status: "false",
          found,
          confidence: 90,
          method: [`Looked for the person in ${nombreReg}'s HR record.`, "The company answered and they are not listed as an employee."],
          sources: [{ kind: "Employment record", name: `${nombreReg} — HR record`, detail: found }],
        };
      }
      const ausente = empresa && exacta && personaId ? hallazgo(i, "ETAPA_NO_EN_HISTORIAL") : undefined;
      if (ausente) {
        return {
          status: "false",
          found: "This stage is not in their history",
          confidence: 75,
          method: ["Compared the stage with the candidate's history in the Nova network.", "The stage is not there."],
          sources: [fuenteHistorial(ausente)],
        };
      }
      if (empresa) {
        return {
          status: "unverified",
          found: `The company exists: ${empresa.nombre} (${empresa.ciudad})`,
          confidence: 40,
          method: ["The company is in the company registry.", "That doesn't prove the candidate worked there."],
          sources: [{ kind: "Public registry", name: "Nova company registry", detail: `${empresa.nombre}: ${empresa.descripcion}` }],
        };
      }
      const no = hallazgo(i, "EMPRESA_NO_ENCONTRADA");
      if (no && personaId) {
        return {
          status: "false",
          found: no.detalle,
          confidence: 85,
          method: ["Looked for the company in the company registry and in the candidate's history.", "It is in neither."],
          sources: [{ kind: "Public registry", name: "Nova company registry", detail: no.detalle }],
        };
      }
      if (no) {
        return {
          status: "unverified",
          found: null,
          confidence: 30,
          method: ["Looked for the company in the company registry: not there.", "Without an identified candidate we can't say it is false."],
          sources: [],
        };
      }
      return sinDato(["No company record to compare with."]);
    }

    if (a.tipo === "puesto") {
      if (periodo) {
        const d = rangoPuesto(x.puesto) - rangoPuesto(periodo.puesto_oficial);
        const found = `Official title: ${periodo.puesto_oficial} (${periodoTexto(periodo)})`;
        const igual = normalizar(x.puesto) === normalizar(periodo.puesto_oficial);
        const [status, confidence]: [Status, number] = igual || d <= 0 ? ["verified", 95] : d === 1 ? ["partial", 75] : ["false", 90];
        return {
          status,
          found,
          confidence,
          method: [`Compared the CV title with ${nombreEmp}'s HR record.`, igual || d <= 0 ? "It matches or is not above the official one." : `The CV is ${d} level(s) above the official title.`],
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
          method: ["Compared the title with the candidate's history in the Nova network.", "The CV puts it above the recorded one."],
          sources: [fuenteHistorial(inf)],
        };
      }
      const conf = hallazgo(i, "ETAPA_CONFIRMADA");
      if (conf) {
        return {
          status: "verified",
          found: conf.detalle,
          confidence: 85,
          method: ["Compared the stage with the candidate's history in the Nova network.", "Their history confirms it."],
          sources: [fuenteHistorial(conf)],
        };
      }
      return sinDato(["No company record or candidate history to compare the title with."]);
    }

    // fechas
    if (periodo) {
      // Compare against the combined span of the periods overlapping the CV entry (several roles in one entry).
      // Sharing only the handover month (intern until July, junior from July) is the next entry, not this one.
      const ini = aMeses(x.inicio);
      const fin = aMeses(x.fin ?? HOY)!;
      const solapan = etapas[i].empleado!.periodos.filter(
        (p) => p === periodo || Math.min(fin, aMeses(p.fecha_baja ?? HOY)!) - Math.max(ini ?? -Infinity, aMeses(p.fecha_alta)!) > 0,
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
        found: `Official dates: ${periodoTexto(periodo)}`,
        confidence,
        method: [`Compared the CV dates with ${nombreEmp}'s HR record.`, `The largest gap is ${d} months.`],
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
        method: ["Compared the dates with the candidate's history in the Nova network.", "They don't match."],
        sources: [fuenteHistorial(dist)],
      };
    }
    const conf = hallazgo(i, "ETAPA_CONFIRMADA");
    if (conf) {
      return {
        status: "verified",
        found: conf.detalle,
        confidence: 85,
        method: ["Compared the dates with the candidate's history in the Nova network.", "They match."],
        sources: [fuenteHistorial(conf)],
      };
    }
    return sinDato(["No company record or candidate history to compare the dates with."]);
  };

  const checks: CheckVerificado[] = afirmaciones.map((a) => {
    const r = evaluar(a);
    let question: string | undefined;
    if (r.status !== "verified") {
      const cita = (a.tipo === "puesto" || a.tipo === "fechas") && (r.status === "false" || r.status === "partial") && r.found;
      question = cita
        ? r.found!.startsWith("The CV says")
          ? `${r.found} What explains the difference?`
          : `The record says ${r.found}. What explains the difference with your CV?`
        : `Can you tell me more about: ${a.label}?`;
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
