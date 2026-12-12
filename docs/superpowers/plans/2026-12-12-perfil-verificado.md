# Perfil verificado: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Un endpoint que recibe un CV y devuelve una lista de comprobaciones por afirmación con la misma forma que la maqueta de `/candidate-profile`, cruzando cada afirmación con los registros de la empresa B (`data/registros_empresas/`) y con el chequeo que ya existe.

**Architecture:** El CV ya extraído (`CvClaims`) se trocea de forma determinista en afirmaciones (empresa, puesto, fechas, logros, años, formación). Cada afirmación se evalúa con reglas deterministas contra el registro de la empresa B y el `ResultadoCheck` de `verificar()`; solo los logros se juzgan con Claude, detrás de una función inyectable para poder probarlo sin clave. El resultado usa los tipos `Check` y `Source` de `src/app/candidate-profile/data.ts`.

**Tech Stack:** Next.js 16 (route handlers), TypeScript, `@anthropic-ai/sdk` con zod, tests con `node:test` vía `tsx --test`.

**Spec:** `linea_base.md` (secciones «Check 1», «Qué se valida primero», «Check 2», «Salida»).

## Global Constraints

- Node está en `C:/Program Files/nodejs`: en Git Bash, `export PATH="/c/Program Files/nodejs:$PATH"` antes de `npx`.
- Tests: `npx tsx --test src/lib/<archivo>.test.ts`. Tipos: `npx next typegen && npx tsc --noEmit`. Lint: `npm run lint`.
- No hay `ANTHROPIC_API_KEY` en esta máquina: ningún test llama a la API.
- No tocar `src/app/candidate-profile/` (lo edita otro compañero) ni `src/components/`. Solo importar tipos de `src/app/candidate-profile/data.ts`.
- Identificadores y textos de usuario en español; comentarios de código en inglés, como el resto del repo.
- Modelo de Claude: `claude-opus-5-5`, con el mismo `FALLBACK` y `output_config: { effort: "low" }` que `src/lib/claude.ts`.
- Antes de escribir un route handler, leer la guía de `node_modules/next/dist/docs/` (AGENTS.md: esta versión de Next tiene cambios).
- Fecha «hoy» del proyecto: `2026-12` (como `HOY` en `src/lib/checks.ts`).
- Umbrales de fechas, iguales a `checks.ts`: diferencia ≤ 3 meses = coincide; ≤ 9 = parcial; > 9 = falso.

## Review Focus

1. **Candidato externo** (no identificado en la red, `persona_id` null): nada puede salir `false` por no estar en el historial; sale `unverified`. Test en Task 3.
2. **Empresa con `nivel_de_respuesta: "solo_fechas_y_puesto"`**: sin logros ni evaluaciones; los logros salen `unverified` sin llamar al juez. Test en Task 3.
3. **Varios periodos en la misma empresa** (ascenso interno): se elige el periodo con más solape con las fechas del CV. Test en Task 1.
4. **Trabajo actual** (`fin: null` en el CV, `fecha_baja: null` en el registro): se trata como `2026-12`. Test en Task 1.
5. **Autónomo** (empresa vacía o «Autónomo/a»): no hay registro; empresa, puesto y fechas salen `unverified`. Test en Task 2 y Task 3.

---

### Task 1: Registros de empresas

**Files:**
- Create: `src/lib/registros.ts`
- Test: `src/lib/registros.test.ts`
- Modify: `package.json` (añadir script `"test": "tsx --test src/lib/*.test.ts"`)

**Interfaces:**
- Produces:
  - `interface PeriodoRegistro { puesto_oficial: string; departamento: string; fecha_alta: string; fecha_baja: string | null; tipo_contrato: string; evidencia: string }`
  - `interface LogroRegistrado { anio: number; descripcion: string; papel: string }`
  - `interface FeedbackCompanero { de_nombre: string; coincidencia: string; relacion: string; texto: string }`
  - `interface EmpleadoRegistro { empleado_id: string; persona_id: string; nombre: string; titulacion_acreditada: string[]; periodos: PeriodoRegistro[]; logros_registrados: LogroRegistrado[]; feedback_de_companeros: FeedbackCompanero[] }`
  - `interface RegistroEmpresa { empresa_id: string; nombre: string; nivel_de_respuesta: "completo" | "solo_fechas_y_puesto"; sistema_rrhh: string; empleados: EmpleadoRegistro[] }`
  - `registroDe(empresaId: string): RegistroEmpresa | null` — lee `data/registros_empresas/<id>.json` con `fs` (ruta desde `process.cwd()`), con caché en memoria.
  - `empleadoEn(empresaId: string, personaId: string): EmpleadoRegistro | null`
  - `periodoPara(empleado: EmpleadoRegistro, inicio: string, fin: string | null): PeriodoRegistro | null` — el periodo con más meses de solape; `null` si ninguno solapa. Fechas `YYYY-MM`; `fin`/`fecha_baja` null = `2026-12`.

- [ ] **Step 1: Tests que fallan** en `registros.test.ts`:
  - `registroDe("E001")?.nombre === "Nubeca"` y `registroDe("E999") === null`.
  - `empleadoEn("E001", "R010")?.nombre === "Héctor V."`; `empleadoEn("E001", "R999") === null`.
  - Con un `EmpleadoRegistro` construido en el test con dos periodos (`2018-01`–`2020-12` «Analista» y `2021-01`–null «Jefe de equipo»): `periodoPara(e, "2021-03", null)?.puesto_oficial === "Jefe de equipo"`; `periodoPara(e, "2019-01", "2019-06")?.puesto_oficial === "Analista"`; `periodoPara(e, "2010-01", "2011-01") === null`.
- [ ] **Step 2:** `npx tsx --test src/lib/registros.test.ts` → FAIL (módulo no existe).
- [ ] **Step 3:** Implementar `src/lib/registros.ts` con las firmas de arriba.
- [ ] **Step 4:** Mismo comando → PASS. `npx tsc --noEmit` sin errores nuevos.
- [ ] **Step 5:** Commit `feat: lectura de registros de empresas (empresa B)`.

### Task 2: Trocear el CV en afirmaciones

**Files:**
- Create: `src/lib/afirmaciones.ts`
- Test: `src/lib/afirmaciones.test.ts`

**Interfaces:**
- Consumes: `CvClaims` de `src/lib/types.ts`.
- Produces:
  - `type TipoAfirmacion = "empresa" | "puesto" | "fechas" | "logro" | "anos" | "formacion"`
  - `interface Afirmacion { id: string; tipo: TipoAfirmacion; etapa: number | null; label: string; claimed: string }`
  - `trocear(claims: CvClaims): Afirmacion[]`

Reglas (exactas):
- Por cada etapa `i` de `claims.experiencias`: tres afirmaciones con ids `e{i}-empresa`, `e{i}-puesto`, `e{i}-fechas`.
  - empresa: `label = "Trabajó en {empresa}"`, `claimed = empresa`.
  - puesto: `label = "{puesto} en {empresa}"`, `claimed = puesto`.
  - fechas: `label = "{empresa}: {inicio} – {fin ?? "actualidad"}"`, `claimed = "{inicio} – {fin ?? "actualidad"}"`.
- Por cada `claims.logros[k]`: id `logro-{k}`, `tipo "logro"`, `etapa null`, `label` = el texto recortado a 80 caracteres, `claimed` = el texto completo.
- Si `anos_experiencia_declarados != null`: id `anos`, `label = "{n} años de experiencia"`, `claimed = "{n}"`.
- Por cada `claims.formacion[k]`: id `formacion-{k}`, `label` y `claimed` = el texto.
- Orden: etapas en orden, luego logros, años y formación.

- [ ] **Step 1: Tests que fallan:** con un `CvClaims` de 2 etapas (la segunda con `fin: null`), 1 logro, `anos_experiencia_declarados: 6` y 1 formación: 9 afirmaciones; ids en el orden `e0-empresa, e0-puesto, e0-fechas, e1-empresa, e1-puesto, e1-fechas, logro-0, anos, formacion-0`; `e1-fechas.claimed` termina en `"actualidad"`. Con `anos_experiencia_declarados: null` no hay `anos`. Una etapa con empresa `"Autónomo/a"` produce igualmente sus tres afirmaciones.
- [ ] **Step 2:** `npx tsx --test src/lib/afirmaciones.test.ts` → FAIL.
- [ ] **Step 3:** Implementar `trocear`.
- [ ] **Step 4:** → PASS.
- [ ] **Step 5:** Commit `feat: trocear el CV en afirmaciones`.

### Task 3: Evaluar cada afirmación

**Files:**
- Create: `src/lib/evaluar.ts`
- Test: `src/lib/evaluar.test.ts`

**Interfaces:**
- Consumes: Task 1 (`registroDe`, `empleadoEn`, `periodoPara`), Task 2 (`Afirmacion`), `verificar()` y `rangoPuesto()`/`aMeses()` de `src/lib/checks.ts`, `buscarEmpresa()` de `src/lib/data.ts`, tipos `Check`, `Source`, `Status` de `src/app/candidate-profile/data.ts`.
- Produces:
  - `type CheckVerificado = Check & { tipo: TipoAfirmacion; etapa: number | null }`
  - `interface VeredictoLogro { status: Status; found: string | null; confidence: number }`
  - `type JuezLogros = (logros: { id: string; texto: string }[], registrados: { empresa: string; descripcion: string; papel: string }[]) => Promise<Record<string, VeredictoLogro>>`
  - `interface PerfilVerificado { candidato: { nombre: string; titular: string | null; ciudad: string | null; persona_id: string | null }; checks: CheckVerificado[] }`
  - `evaluarCv(claims: CvClaims, opciones?: { personaId?: string | null; juez?: JuezLogros }): Promise<PerfilVerificado>`

Reglas (exactas). Fuentes: registro → `kind "Employment record"`, `name "{empresa} — registro de RR. HH."`, `detail` = puesto oficial y fechas del periodo; historial del dataset → `kind "Network overlap"`, `name "Historial en la red de Nova"`; registro de empresas del dataset → `kind "Public registry"`.
- Candidato: `verificar(claims, personaId)`; `persona_id = resultado.candidato?.persona_id ?? null`. El registro de la etapa: `empresa = buscarEmpresa(etapa.empresa)`; `empleado = empresa && persona_id ? empleadoEn(empresa.empresa_id, persona_id) : null`; `periodo = empleado ? periodoPara(empleado, inicio, fin) : null`.
- **empresa:** periodo → `verified`, confidence 95. Sin periodo pero hallazgo `ETAPA_CONFIRMADA` en esa etapa → `verified`, 85. Empresa existe sin más → `unverified`, 40, fuente Public registry. `EMPRESA_NO_ENCONTRADA` con candidato identificado → `false`, 85; sin identificar → `unverified`, 30.
- **puesto:** con periodo, `d = rangoPuesto(claimed) - rangoPuesto(periodo.puesto_oficial)`; nombres iguales normalizados o `d <= 0` → `verified` 95; `d === 1` → `partial` 75; `d >= 2` → `false` 90. Sin periodo, usar el hallazgo `TITULO_INFLADO` del check (aviso → `partial` 70, alerta → `false` 85) o `ETAPA_CONFIRMADA` → `verified` 85; si nada → `unverified` 0.
- **fechas:** con periodo, diferencia máxima en meses entre inicio/fin del CV y `fecha_alta`/`fecha_baja` (null = `2026-12`): ≤ 3 → `verified` 95; ≤ 9 → `partial` 75; > 9 → `false` 90. Sin periodo, `FECHAS_DISTINTAS` o `SIGUE_ACTUAL_FALSO` del check (aviso → `partial` 70, alerta → `false` 85), `ETAPA_CONFIRMADA` → `verified` 85, si nada → `unverified` 0.
- **logro:** reunir `logros_registrados` de los empleados encontrados en todas las etapas. Si no hay ninguno (incluye `solo_fechas_y_puesto`) o no hay `juez` → `unverified` 0 sin llamar al juez. Si hay, una sola llamada al juez con todos los logros; usar su veredicto; fuente Employment record.
- **anos:** hallazgo `ANOS_INFLADOS` alerta → `false` 85, aviso → `partial` 70; candidato identificado sin ese hallazgo → `verified` 80; si no → `unverified` 0.
- **formacion:** algún `titulacion_acreditada` de los empleados encontrados cuyo texto normalizado contenga, o esté contenido en, el de la afirmación → `verified` 90; si no → `unverified` 0.
- `found`: lo que dice la fuente en una frase (p. ej. `"Puesto oficial: Subdirectora de hotel (2019-04 – 2023-02)"`); `null` si `unverified` sin dato.
- `method`: 1 a 3 frases de los pasos seguidos.
- `question`: para todo lo que no sea `verified`, `"¿Puedes contarme más sobre: {label}?"` salvo `false`/`partial` de puesto o fechas, que citan el dato: `"El registro dice {found}. ¿Qué explica la diferencia con tu CV?"`.

- [ ] **Step 1: Tests que fallan** (sin red ni API; `persona_id` reales del dataset):
  - CV veraz de `R132` (las `claims` de `demo-veraz` en `data/cvs/verdad.json`, cargadas con `fs` en el test): ningún check `false`.
  - CV adornado de `R107` (`demo-adornado`): el check `e3-puesto` es `partial` o `false` y `e0-fechas` es `partial` o `false` (distorsiones `puesto_un_escalon` en etapa 3 y `fechas_redondeadas` en etapa 0).
  - Las mismas `claims` de `demo-adornado` con `personaId` no identificable (cambiar `nombre` a `"Persona Desconocida"`): ningún check `false` por `e*-empresa`.
  - Un `juez` falso que devuelve `{ status: "false", found: "x", confidence: 80 }` para todos: si hay logros registrados, los checks de logro salen `false`; con una empresa `solo_fechas_y_puesto`, el juez no se llama (contar llamadas).
  - Una etapa `"Autónomo/a"`: sus tres checks son `unverified`.
  - Todo check que no es `verified` tiene `question`.
- [ ] **Step 2:** `npx tsx --test src/lib/evaluar.test.ts` → FAIL.
- [ ] **Step 3:** Implementar `evaluarCv` y las reglas.
- [ ] **Step 4:** → PASS; `npm test` pasa entero.
- [ ] **Step 5:** Commit `feat: evaluar afirmaciones contra registros y chequeo`.

### Task 4: Endpoint y prueba con los 3 CV de demo

> Decisión del usuario: la llamada a la API de Claude para juzgar logros (`juzgarLogros`) se deja para más adelante. En esta tarea no se toca `src/lib/claude.ts`; el endpoint llama a `evaluarCv` sin `juez`, así que los logros salen `unverified`. Lo de abajo sobre `juzgarLogros` queda como referencia para entonces.

**Files:**
- Create: `src/app/api/profile/route.ts`
- Create: `scripts/perfil-demo.ts`
- Modify: `package.json` (script `"perfil-demo": "tsx scripts/perfil-demo.ts"`)

**Interfaces:**
- Consumes: Task 3 (`evaluarCv`, `JuezLogros`, `PerfilVerificado`), `extraerClaims`, `hayClave` de `src/lib/claude.ts`.
- Produces:
  - `juzgarLogros: JuezLogros` en `claude.ts`: una llamada con structured output (zod) que devuelve, por cada id, `status` (`verified` si un logro registrado lo respalda tal cual; `partial` si lo respalda pero el CV exagera cifra o papel; `false` si lo contradice; `unverified` si no hay relación), `found` (el logro registrado citado) y `confidence` 0–100.
  - `POST /api/profile`, multipart: `cv` (PDF o texto) o `texto`, o `cvId` (un `id` de `data/cvs/verdad.json`). Con `cvId` y sin clave, usa las `claims` del archivo; con clave y `cvId`, lee el PDF `data/cvs/<archivo>` y extrae con Claude. Respuesta `200` con `PerfilVerificado`; errores como `respuestaError` de `src/lib/server.ts`. El juez solo se pasa si `hayClave()`.
  - `scripts/perfil-demo.ts`: para `demo-veraz`, `demo-adornado` y `demo-falso`, ejecuta `evaluarCv` con las `claims` de `verdad.json` y `personaId` = su `persona_id`, imprime un conteo por estado y, por cada distorsión del archivo, si algún check de su `etapa` salió `partial` o `false`.

- [ ] **Step 1:** (Aplazado: `juzgarLogros`.) Sin cambios en `claude.ts`.
- [ ] **Step 2:** Implementar el route handler, sin `juez` (leer antes la guía de route handlers en `node_modules/next/dist/docs/`).
- [ ] **Step 3:** Implementar el script y ejecutarlo: `npm run perfil-demo`. Esperado: `demo-veraz` sin `false`; en `demo-adornado` y `demo-falso`, cada distorsión con etapa no nula aparece detectada (si alguna no se detecta, anotarlo en el informe, no forzarlo).
- [ ] **Step 4:** `npx next typegen && npx tsc --noEmit` y `npm run lint` sin errores nuevos; `npm test` pasa.
- [ ] **Step 5:** Commit `feat: endpoint /api/profile y prueba con los CV de demo`.
