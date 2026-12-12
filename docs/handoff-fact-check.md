# Handoff: motor de revisión de CVs (fact check)

Repo: `C:\Users\jborr\dev\random`. Todo lo de este motor está en `main`; la rama `feat/verifier-agent` de mlaina entró con el PR #3.
Primera versión: 12-12-2026, 18:15, según tres hilos: verificación agéntica de líneas de CV (51fe5133), backend / perfil verificado (a02d1152) y correo a referentes (5aaf73a0).
Actualizado: 12-12-2026, 20:30 (mlaina), con lo que entró después en `main` y la prueba del agente en vivo, en local y en producción.

> [!NOTE]
> Último commit revisado: `9765234` (fix del PDF, Javier). Producción: https://random-rosy-five.vercel.app

---

## 1. Qué hay hecho

Diseño: `flujo_verificacion.md`, `linea_base.md` y `docs/superpowers/plans/2026-12-12-verificacion-agentica.md` (plan en 6 piezas; la 6 está a medias).

**Flujo por CV** (`perfilCompleto` en `src/lib/perfil-verificado.ts`): `perfilDe` → `aplicarAgente` → `conCache` → `aplicarRevision`.
- Cuatro estados por línea: verified, partial, false y unverified. Un veredicto sin fuentes pasa a unverified (`exigirEvidencia` en `src/lib/revision.ts`).
- Líneas críticas: salen del contexto del reclutador y se ajustan con Claude (`revisarCv`). Son 5, u 8 si el riesgo es alto.
- Caché: `src/lib/cache-verificaciones.ts` (tabla de Supabase `verificaciones`, ya creada en el proyecto `fast-check`; si no hay Supabase, usa kv).
- Veredicto global (`src/lib/resultado-combinado.ts`): puntuación y veredicto salen de los checks del perfil (motor + `evaluar` + agente + referentes) y se guardan en `c.resultado`; los números del motor antiguo quedan en `resultado.motor`. La lista, el dashboard y el MCP ven lo mismo que la ficha.
- Agente verificador (Managed Agents, `src/lib/agente.ts`): una sesión por CV, con web_search, web_fetch y el MCP de Nova en solo lectura. Arranca al subir o volver a leer el CV; la ficha lo consulta cada 6 s (`.../candidates/[cid]/agente/route.ts`). Si el CV trae un enlace de LinkedIn, usa el slug para buscar el perfil en Nova.
  - Las reglas de trabajo (`REGLAS_SESION`) van en el primer mensaje de cada sesión: cambiarlas no obliga a repetir `agente-setup`.
  - Cola: como mucho `AGENTE_PARALELO` sesiones a la vez (3 por defecto); el resto queda «en_cola» y arranca solo. Más de 15 min pasa a plan B.
  - Progreso (`src/lib/agente-progreso.ts`, `src/components/fc/AgentPanel.tsx`): el agente escribe `CHECKING <id>: …` y `DONE <id>: <veredicto> — …`; la ficha enseña, línea por línea, cada consulta a Nova, búsqueda web y página abierta, con su minuto, por qué falló si falló, el veredicto y las fuentes.
- Referentes desde Nova: excompañeros con 6 meses o más de solape que no estén en la empresa actual; los 2 de mayor solape por etapa (`colegasComoReferentes`). Un segundo agente (el de contactos, el único con `contact_reveal`) busca sus emails. A los demás se les deduce un email `nombre.apellido@empresa.com`, marcado como deducido.

### Motor de verificación
| Pieza | Commit | Notas |
|---|---|---|
| Perfil verificado contra registros de RR. HH. | `5d8d343` | `src/lib/perfil-verificado.ts` (riesgo y líneas críticas), `src/lib/registros.ts` + `data/registros_empresas/` |
| Juez de logros con Claude | `a744ecd`, arreglos en `33d65a7` | `src/lib/claude.ts` (`juzgarLogros` ~l.154, `revisarCv`). Si el juez falla, el perfil sigue. «Inflado» cuenta como partial y «no ocurrió» como false |
| `evaluar.ts` en la ficha | `91267db` | Sus checks de empresa, puesto y fechas sustituyen a los de `profile.ts` cuando el registro tiene datos. Los logros se pueden pulsar en la ficha |
| Agente de verificación + Nova | `84ee24f`, `f031723`, `f411fc9`, `22d65b1` y arreglos para CVs reales | Verifica cada línea con perfiles de Nova y propone referentes reales. La prioridad es: primero las líneas críticas, después puestos y fechas de todas las etapas. Tope de **20 líneas**, o 36 si las de más son críticas o datos de etapa |
| Ejecuciones guardadas (plan B) | `a476e3c` | `data/agente-guardado.json`, indexado por una huella del CV. Se usa si la sesión falla o con `AGENTE_SOLO_GUARDADO=1` |

Motor antiguo de reglas: `src/lib/checks.ts` → `verificar()`.

### Referentes
| Pieza | Commit | Notas |
|---|---|---|
| Selección y clasificación | `a732c2b` | Determinista: hasta 3 afirmaciones de etapas pasadas, 2 excompañeros por afirmación y como mucho 2 preguntas por persona. Las respuestas se clasifican como Confirms / Qualifies / Contradicts / Doesn't know, con cita |
| Envío real por Resend + Outbox | `0cf13d9` | `src/lib/correo.ts` (`decidirEnvio`, `enviarPendientes` idempotente) |
| Enlace firmado, chat y voz | `363e25a` | `src/lib/testigo.ts` (token HMAC), `src/app/witness/[token]/page.tsx`, `api/witness/{reply,session}` |
| Sin paso de aprobación | `8b3a75d` (Luis) | «Ask referees» envía en el momento. El correo solo lleva el enlace |
| ElevenLabs con URL firmada y modo texto | `fd9fec5` (Luis) | `scripts/elevenlabs-agente.ts` |
| Candidatos de prueba en la posición Data | `d491739` | Beatriz V., Daniela C. y Diego S. |

Interfaz: `src/app/positions/[id]/candidates/[cid]/Ficha.tsx`, `src/components/fc/WitnessChat.tsx` y `WitnessVoice.tsx`.

---

## 2. Pendiente (por prioridad)

### Resuelto desde la primera versión
| Punto | Quién | Cómo |
|---|---|---|
| 1. Veredicto global solo del motor antiguo | mlaina | `resultado-combinado.ts` (ver sección 1). demo-falso: la lista ya cuenta 5 false, como la ficha |
| 2. Probar con la key real (en parte) | mlaina, equipo | Juez de logros: demo-adornado sale partial y demo-falso con 5 false. Agente en vivo en local y en producción (sección 5). Clasificador de respuestas: probado en producción con el correo (`docs/email-status.md`) |
| 5. Empresas inventadas | mlaina | Regla 4 del prompt: una empresa que no está en el historial de Nova, cuando en esas fechas aparece otra, es false |
| 6. Alertas derivadas | mlaina | «Two jobs at once», «Gap in the career» y «Very fast promotion» pasan a verified cuando las fechas (y los cargos) de las dos etapas están verificados; si alguno es false, lo dice el método |
| 8. Medir el motor nuevo | mlaina | `npm run eval:perfil` (`scripts/eval-profile.ts`). Sin key: 123 de 136 mentiras detectadas (90 %); 79 de 80 CV veraces sin ninguna línea marcada; 2 de 2434 líneas verdaderas marcadas |
| 9. Correo y página del referente en real | equipo | Funciona de punta a punta en producción: Resend, enlace, chat o voz y respuesta en la ficha. Detalle y variables en `docs/email-status.md` |
| 11. `agente-guardar` | Javier | Resultados guardados de los CV de ejemplo y demo en `74c7659` |
| 12. Migración `0004_verificaciones` | mlaina | Aplicada en el proyecto `fast-check` de Supabase |
| 13. Variables del agente en Vercel | mlaina | `AGENTE_ID`, `AGENTE_CONTACTOS_ID`, `AGENTE_ENV_ID` y `NOVA_VAULT_ID` puestas; el agente corre en producción. Las de correo, ver `docs/email-status.md` |
| Reintentos y contactos sin dirección | mlaina | Botón «Try again» (hasta 3 intentos, con otra clave de idempotencia) y campo para escribir la dirección a mano |
| Idioma del agente de voz | Luis | Una voz para español y otra para inglés y el resto de idiomas (`89b3696`, `02fdc28`) |
| Referencias | Javier | Son un paso opcional tras verificar el CV (`4134138`); los claims críticos sin verificar las piden solos (`0fe032d`) |

### Sigue pendiente
1. **Probar con el CV de Irene** (antiguo punto 3): prioridad, tope de líneas y si Quantiva sale como false. No está en el repo; está en `C:\Users\jborr\nova_cvs\`.
2. **Empresa inventada cuando el candidato no está en Nova**: con Kevin M. (Quantiva Consulting) y Andrés C. (Helixmont Advisory) el agente no encontró al candidato en Nova y dejó la etapa en unverified, no en false: sin su historial no puede ver dónde estaba en esas fechas. Decidir si basta con que la empresa no exista ni en Nova ni en la web.
3. **Búsqueda de emails y `contact_reveal`** (antiguo punto 4): sin probar. Revela datos reales y gasta créditos: **necesita el visto bueno de Javier**.
4. **Referente simulado y revisión de riesgo con la key**: sin comprobar.
5. **Pieza 6 del plan** (antiguo punto 7): el CV real del compañero para la demo.
6. **Agente de ElevenLabs** (antiguo punto 10): comprobar que `ELEVENLABS_AGENT_ID` apunta al agente que conoce `preguntas`, `n_preguntas`, `contexto` y `afirmaciones`.
7. **El panel del agente al terminar**: Luis lo oculta cuando el agente termina (`e2ddf24`), así que lo que hizo línea por línea solo se ve mientras trabaja o si falló. Si se quiere ver después, basta con quitar esa línea: el panel ya sabe quedarse recogido («See what the agent did»).

### Decisiones abiertas
- **Contestar respondiendo al correo**: no se ofrece; haría falta montar la recepción de correos entrantes.
- **Punto 2 de «Sigue pendiente»**: cuándo una empresa que nadie conoce cuenta como false.

### Fuera del MVP
Recordatorio a las 24 h y caducidad a las 48 h para los referentes, Apollo, usar la JD para ordenar afirmaciones, quitar la ordenación por prioridad en `PositionView.tsx`, sacar `store/positions.json` de git y los 2 avisos de eslint en `scripts/cvs/generar.ts`.

---

## 3. Arrancar y probar

```powershell
npm install            # imprescindible: si no, faltan @elevenlabs/react y @modelcontextprotocol/sdk
npx next typegen       # antes de tsc; si no, faltan RouteContext y PageProps
npx tsc --noEmit
npm test               # 78 tests en src/lib a 12-12, 20:30
npm run lint
npm run build
npm run perfil-demo    # demo-veraz / demo-adornado / demo-falso
npm run eval:perfil    # el motor nuevo contra los 197 CV de verdad.json
npm run agente-guardar -- demo-falso
npm run agente-setup   # crea agentes nuevos: actualiza sus IDs en Vercel y repite npm run nova-oauth
```

Si Node no está en el PATH, llama a `"C:\Program Files\nodejs\node.exe"` directamente.

**Variables** (ver `.env.example`):
- Agente: `ANTHROPIC_API_KEY`, `AGENTE_ID`, `AGENTE_CONTACTOS_ID`, `AGENTE_ENV_ID`, `NOVA_VAULT_ID`, `AGENTE_SOLO_GUARDADO`, `AGENTE_PARALELO`
- Correo: `RESEND_API_KEY`, `CORREO_REMITENTE`, `CORREO_PERMITIDOS`, `CORREO_REDIRIGIR`
- Enlaces: `TESTIGO_SECRETO`, `APP_URL`
- Voz: `ELEVENLABS_API_KEY`, `ELEVENLABS_AGENT_ID`
- Almacén: Supabase o Upstash Redis

**Datos**
- Sintéticos: `data/registros_empresas/`, `respuestas.json`, `historial_laboral.json`, `relaciones.json` y `verdad.json` (197 CV con sus distorsiones).
- CVs de Nova (bueno, medio y malo: Carla, Vanesa e Irene): fuera del repo, en `C:\Users\jborr\nova_cvs\`, con `verdad.md`.

**Probar los referentes de punta a punta**
1. En la posición Data, abre Beatriz V., Daniela C. o Diego S. y pulsa «Ask referees».
2. Abre «Referee's answer page» en una ventana privada y contesta.
3. En unos 10 s la ficha muestra la respuesta.

---

## 4. Riesgos y gotchas
- **La key de `.env.local` es de otra organización.** Con ella, los IDs del agente, del entorno y del vault de Nova dan 404. Usa la `ANTHROPIC_API_KEY` de Vercel, pasándola en el comando (`ANTHROPIC_API_KEY=... npm run ...`); pídesela a Javier y no la metas en git. Con la key buena, los IDs se pueden listar en la cuenta: «Verificador de CV» (`agent_01HvwP2Y6vv74BuswCLwgaqA`), «Contactos de referentes» (`agent_01SaHTLZqPBivUZa2rtoTPjr`), entorno `verificador-cv` (`env_01RASu554tA4GG6besLfQyyb`) y vault «Nova (hackathon)» (`vlt_011Chx3LNU89chR92SaDofNu`). Si se vuelve a crear el vault con otra key, hay que repetir `npm run nova-oauth`, y el login en el navegador lo hace Javier.
- **El MCP de Nova solo admite OAuth**: `NOVA_API_KEY` da 401. El token está en el vault y se renueva solo.
- **Seguridad**: el agente verificador no puede revelar contactos ni enviar nada. Solo revela el agente de contactos, y los correos reales solo van a `CORREO_PERMITIDOS`.
- **CVs ficticios**: los 197 de `data/cvs` no están en Nova, así que con el agente casi todo sale unverified, con su motivo. Para probar el agente con datos reales, usa los CVs de Nova.
- **`identificarCandidato`** ya no empareja solo por nombre: necesita al menos una empresa en común con el dataset.
- **Sin key, todo degrada sin avisar**: los logros salen unverified, los referentes responden con plantillas y el clasificador usa reglas. Que funcione sin key no prueba que la IA funcione.
- **Límite de peticiones de Nova**: varias sesiones en paralelo devuelven 429. Ahora hay cola (`AGENTE_PARALELO`), y el prompt pide reintentar. Un CV tarda de 1 a 7 min.
- **La búsqueda de Nova a veces se cae**: el 12-12 por la tarde `search_execute` daba timeouts de 2 min y errores 500/503. El agente reintenta y sigue por la web, pero la línea acaba en unverified. La ficha dice qué llamadas fallaron y por qué.
- **Errores ya corregidos que conviene vigilar**:
  - Una persona real se emparejaba por nombre con una persona sintética de los datos.
  - Las certificaciones de gente real se daban por verificadas con un registro simulado.
- **En Vercel no hay persistencia en el servidor**: el estado vive en la copia del navegador (`lib/copy.ts`, `FromBrowser.tsx`). Sin Supabase ni Redis, el enlace del referente devuelve «This link is no longer valid». Las respuestas del referente solo están en el servidor; no quites `fusionarRespuestas`.
- **Remitente**: con `onboarding@resend.dev`, Resend solo entrega al email del dueño de la cuenta. Con un dominio sin verificar, el envío queda como «Failed».
- **Consentimiento**: solo se le dice al referente que el candidato aceptó cuando `autorizacion === "si"`.
- **Token del enlace**: es base64 legible (no se puede modificar, pero se leen los ids). Si cambias la clave de firma, todos los enlaces ya enviados dejan de valer.
- **Rondas de referentes**: cada «Ask referees» crea una ronda nueva y las respuestas de rondas anteriores no se aplican.
- **Regla de la empresa actual**: no se pregunta por la etapa actual ni se contacta a quien trabaja allí hoy. Sí se contacta a excompañeros de etapas anteriores en esa misma empresa (caso r190 en Indarta).
- **Ficheros de mlaina**: `profile.ts`, `page.tsx` y `FromBrowser.tsx` llevan overlays nuestros. Avisa antes de tocarlos.
- **Formato y almacén local**: hay ficheros con CRLF (`autocrlf=true`). `store/positions.json` está en git y las pruebas locales lo modifican.
- **Datos de la demo**: el dataset es sintético. En la demo se vende el método, no los datos.

---

## 5. Cambios de `feat/verifier-agent` (mlaina, PR #3, en `main`)

Lo que no está ya en las secciones 1 y 2:
- **Javier: toqué tu `evaluar.ts`**: el filtro de periodos solapados es `overlap > 0` (antes `>= 0`, que juntaba dos periodos que comparten el mes de traspaso, caso r190) y usa `empresaDeEtapa` (`data.ts`) para elegir la empresa de cada etapa.
- **Menos falsas alarmas**: CV con solo años, años redondeados (más de 2 años de diferencia es alerta; menos, aviso), mes de traspaso entre empleos y nombres de empresa genéricos. Se revisan todos los títulos del CV, no solo el más alto.
- `app/layout.tsx` llama a `connection()` antes de leer cookies: quita el error de `Date.now()` al prerenderizar.
- La duración del agente sale del último evento de la sesión, no de cuándo la app volvió a mirar.

**Probado en vivo con la key**
- Local (12-12, 19:15–19:25):
  - Diego S. (PDF de demo pegado como texto): 2 logros, 9 consultas, 1 min. Escribe las líneas CHECKING/DONE y la ficha las enseña.
  - Kevin M. (ejemplo de la red con mentiras): etapa crítica en Quantiva Consulting, 14 consultas, 7 min. Nova fallaba (timeouts, 500/503); el agente reintentó, siguió por la web y lo dejó en unverified explicando por qué.
- Producción (12-12, 20:15): Andrés C. (Backend developer): 2 líneas de Helixmont Advisory, 19 consultas, 1 min, sin errores de Nova. Unverified: no está en Nova y la empresa no deja rastro.
