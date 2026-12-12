# Handoff: motor de revisión de CVs (fact check)

Repo: `C:\Users\jborr\dev\random`. Todo está en `main`: no hay PRs abiertos ni ramas vivas (`feat/correo-referentes` = `main` en `d491739`).
Estado a 12-12-2026, 18:15, según tres hilos: verificación agéntica de líneas de CV (51fe5133), backend / perfil verificado (a02d1152) y correo a referentes (5aaf73a0).

> [!NOTE]
> Último commit revisado: `45e5e3e` (merge de feat/mcp-jobs). El árbol de trabajo estaba limpio.

---

## 1. Qué hay hecho

Diseño: `flujo_verificacion.md`, `linea_base.md` y `docs/superpowers/plans/2026-12-12-verificacion-agentica.md` (plan en 6 piezas; la 6 está a medias).

**Flujo por CV** (`perfilCompleto` en `src/lib/perfil-verificado.ts`): `perfilDe` → `aplicarAgente` → `conCache` → `aplicarRevision`.
- Cuatro estados por línea: verified, partial, false y unverified. Un veredicto sin fuentes pasa a unverified (`exigirEvidencia` en `src/lib/revision.ts`).
- Líneas críticas: salen del contexto del reclutador y se ajustan con Claude (`revisarCv`). Son 5, u 8 si el riesgo es alto.
- Caché: `src/lib/cache-verificaciones.ts` (tabla de Supabase `verificaciones`; si no hay Supabase, usa kv).
- Agente verificador (Managed Agents, `src/lib/agente.ts`): una sesión por CV, con web_search, web_fetch y el MCP de Nova en solo lectura. Arranca al subir o volver a leer el CV; la ficha lo consulta cada 6 s (`.../candidates/[cid]/agente/route.ts`). Si el CV trae un enlace de LinkedIn, usa el slug para buscar el perfil en Nova.
- Referentes desde Nova: excompañeros con 6 meses o más de solape que no estén en la empresa actual; los 2 de mayor solape por etapa (`colegasComoReferentes`). Un segundo agente (el de contactos, el único con `contact_reveal`) busca sus emails. A los demás se les deduce un email `nombre.apellido@empresa.com`, marcado como deducido.

### Motor de verificación
| Pieza | Commit | Notas |
|---|---|---|
| Perfil verificado contra registros de RR. HH. | `5d8d343` | `src/lib/perfil-verificado.ts` (riesgo y líneas críticas), `src/lib/registros.ts` + `data/registros_empresas/` |
| Juez de logros con Claude | `a744ecd`, arreglos en `33d65a7` | `src/lib/claude.ts` (`juzgarLogros` ~l.154, `revisarCv`). Si el juez falla, el perfil sigue. «Inflado» cuenta como partial y «no ocurrió» como false |
| `evaluar.ts` en la ficha | `91267db` | Sus checks de empresa, puesto y fechas sustituyen a los de `profile.ts` cuando el registro tiene datos. Los logros se pueden pulsar en la ficha |
| Agente de verificación + Nova | `84ee24f`, `f031723`, `f411fc9`, `22d65b1` y arreglos para CVs reales | Verifica cada línea con perfiles de Nova y propone referentes reales. La prioridad es: primero las líneas críticas, después puestos y fechas de todas las etapas. Tope de **20 líneas** |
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

### P0: necesario para que el fact check sea coherente
1. **El veredicto y la puntuación globales salen solo del motor antiguo.** `c.resultado = verificar()` se calcula en `server.ts:125`, `seed.ts:174`, `mcp-server.ts:272`, `api/check/route.ts:43` y `agente-guardar.ts:49`. La lista, el dashboard y el MCP no ven lo que encuentran `evaluar` ni los referentes. Ejemplo: demo-falso tiene 5 false en la ficha, pero la lista solo cuenta 4. Hay que recalcular la puntuación con los checks combinados y guardarla en `c.resultado`. Unas 1-2 h; toca ficheros de otros.
2. **Nada se ha probado con la API key real**: ni el juez de logros, ni el referente simulado, ni el clasificador, ni la revisión de riesgo. Lo esperado: en demo-adornado, el logro sale como partial («8,1 a 9,2» frente a «8,1 a 8,6»).
3. **Comprobar el cambio de prioridad y el tope de 20 líneas con el CV de Irene.** Está en main pero sin comprobar: se interrumpió la prueba. En la prueba anterior, BTG Pactual y Quantiva (inventada) se quedaron sin revisar.
4. **Comprobar que la búsqueda de emails sigue conectada** desde que `8b3a75d` quitó el paso de aprobación: `buscarEmails` y `aprobarReferentes` dependían de la aprobación.
5. **Empresas inventadas** (como Quantiva): solo salen como false si el agente las recibe. Conviene pedirle en el prompt que marque como false una empresa que no aparece en el perfil cuando en esas mismas fechas aparece otra.

### P1: medir el motor y dejarlo listo para la demo
6. **Alertas derivadas** (como «Two jobs at once»): ya no se mandan al agente y se quedan unverified. Falta decidir si se resuelven a partir de los veredictos de fechas.
7. **Pieza 6 del plan**: falta el CV real del compañero para la demo y revisar los resultados guardados.
8. **El motor nuevo no se mide.** `npm run eval` (`scripts/eval.ts`) solo prueba `verificar()`. Falta pasar `evaluar` y las líneas críticas por los 197 CV de `verdad.json`: aciertos por tipo de distorsión y falsos positivos en los CV veraces. Es la cifra para el pitch.
9. **El correo y la página del referente no se han probado en real**: no ha salido ningún correo por Resend y nadie ha probado la voz ni el chat en un navegador. En Vercel no se ha probado nada. El servidor sí se probó de punta a punta contra el almacén local.
10. **Volver a crear el agente de ElevenLabs** con el script actual y actualizar `ELEVENLABS_AGENT_ID`. El agente antiguo no conoce las variables `preguntas`, `n_preguntas`, `contexto` ni `afirmaciones`.
11. `agente-guardar` se estaba ejecutando con la key de Vercel para rellenar `data/agente-guardado.json`. Comprobar que terminó y hacer commit del resultado.

### Tareas de admin (infraestructura)
12. Aplicar `supabase/migrations/0004_verificaciones.sql` en el SQL Editor de Supabase. Sin la tabla, la caché falla con PGRST205 y solo se usan los resultados de la ejecución en curso; el resto sigue funcionando.
13. En Vercel: `NOVA_VAULT_ID`, `AGENTE_ID`, `AGENTE_CONTACTOS_ID`, `AGENTE_ENV_ID`, las variables de correo (`RESEND_API_KEY`, `CORREO_REMITENTE`, `CORREO_PERMITIDOS`, `CORREO_REDIRIGIR`) y `ELEVENLABS_AGENT_ID`.

### Decisiones abiertas
- **Revelar emails en Nova** (el agente de contactos con `contact_reveal`) con los referentes de Irene o Carla: gasta créditos y saca datos de contacto reales. Nunca se ha probado y **necesita el visto bueno de Javier**.
- **Idioma del agente de voz**: el script lo crea en español y la página está en inglés.
- **Reintentos**: un envío `fallido` no se reintenta nunca y no hay botón para hacerlo a mano.
- **Contactos sin dirección**: si la búsqueda no encuentra email, el contacto se queda en «Waiting for email» para siempre. Si se responde antes de tener dirección, el correo nunca se envía.
- **Contestar respondiendo al correo**: ya no se ofrece; haría falta montar la recepción de correos entrantes.

### Fuera del MVP
Recordatorio a las 24 h y caducidad a las 48 h para los referentes, Apollo, usar la JD para ordenar afirmaciones, quitar la ordenación por prioridad en `PositionView.tsx`, sacar `store/positions.json` de git y los 2 avisos de eslint en `scripts/cvs/generar.ts`.

---

## 3. Arrancar y probar

```powershell
npm install            # imprescindible: si no, faltan @elevenlabs/react y @modelcontextprotocol/sdk
npx next typegen       # antes de tsc; si no, faltan RouteContext y PageProps
npx tsc --noEmit
npm test               # 58-62 tests según el hilo
npm run lint
npm run build
npm run perfil-demo    # demo-veraz / demo-adornado / demo-falso
npm run agente-guardar -- demo-falso
npm run agente-setup   # crea agentes nuevos: actualiza sus IDs en Vercel y repite npm run nova-oauth
```

Si Node no está en el PATH, llama a `"C:\Program Files\nodejs\node.exe"` directamente.

**Variables** (ver `.env.example`):
- Agente: `ANTHROPIC_API_KEY`, `AGENTE_ID`, `AGENTE_CONTACTOS_ID`, `AGENTE_ENV_ID`, `NOVA_VAULT_ID`, `AGENTE_SOLO_GUARDADO`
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
- **La key de `.env.local` es de otra organización.** Con ella, los IDs del agente, del entorno y del vault de Nova dan 404. Usa la `ANTHROPIC_API_KEY` de Vercel, pasándola en el comando (`ANTHROPIC_API_KEY=... npm run ...`); pídesela a Javier y no la metas en git. Los IDs ya están en `.env.local`. Si se vuelve a crear el vault con otra key, hay que repetir `npm run nova-oauth`, y el login en el navegador lo hace Javier.
- **El MCP de Nova solo admite OAuth**: `NOVA_API_KEY` da 401. El token está en el vault y se renueva solo.
- **Seguridad**: el agente verificador no puede revelar contactos ni enviar nada. Solo revela el agente de contactos, y los correos reales solo van a `CORREO_PERMITIDOS`.
- **CVs ficticios**: los 197 de `data/cvs` no están en Nova, así que con el agente casi todo sale unverified, con su motivo. Para probar el agente con datos reales, usa los CVs de Nova.
- **`identificarCandidato`** ya no empareja solo por nombre: necesita al menos una empresa en común con el dataset.
- **Sin key, todo degrada sin avisar**: los logros salen unverified, los referentes responden con plantillas y el clasificador usa reglas. Que funcione sin key no prueba que la IA funcione.
- **Límite de peticiones de Nova**: varias sesiones en paralelo devuelven 429. El prompt pide reintentar, pero si se suben muchos CVs a la vez todo puede quedar unverified. Cada CV tarda unos 3-4 min.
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

## 5. Actualización: rama `feat/verifier-agent` (mlaina, 12-12-2026 noche)

**Hecho, por número de la sección 2**
- **1. Veredicto global combinado**: `lib/resultado-combinado.ts` recalcula puntuación y veredicto con los checks del perfil (motor + `evaluar` + agente + referentes) y lo guarda en `c.resultado`. Los números del motor antiguo quedan en `resultado.motor`. Se recalcula al comprobar, al importar del ATS, en cada consulta del agente y al llegar respuestas de referentes; los ejemplos del almacén salen ya combinados. demo-falso: la lista ya cuenta 5 false, como la ficha.
- **5. Empresas inventadas**: regla 4 del prompt (`REGLAS_SESION` en `agente.ts`). Las reglas van en el primer mensaje de cada sesión: **no hace falta repetir `agente-setup`**.
- **6. Alertas derivadas** («Two jobs at once», «Gap in the career», «Very fast promotion»): pasan a verified cuando las fechas (y los cargos) de las dos etapas están verificados; si alguno es false, se señala en el método.
- **8. El motor nuevo se mide**: `npm run eval:perfil` (`scripts/eval-profile.ts`). Sin key: 90 % de las mentiras detectadas; 79 de 80 CV veraces sin ninguna línea marcada; 2 de 2434 líneas verdaderas marcadas.
- **Reintentos** y **contactos sin dirección**: botón «Try again» (hasta 3 intentos, con otra clave de idempotencia) y campo para poner la dirección a mano.

**Otros cambios**
- **Cola del agente**: como mucho `AGENTE_PARALELO` sesiones a la vez (3 por defecto); el resto queda «en_cola» y arranca solo. Una sesión de más de 15 min pasa a Plan B.
- **Progreso en la ficha** (`lib/agente-progreso.ts`, `components/fc/AgentPanel.tsx`): estado del agente y, línea por línea, cada consulta a Nova, búsqueda web y página abierta, con su minuto, veredicto y fuentes. Sale de los eventos de la sesión y de las líneas `CHECKING <id>: …` / `DONE <id>: <veredicto> — …` que el prompt pide escribir (regla 7).
- **Menos falsas alarmas**: CV con solo años, años redondeados (+2 años como mucho = aviso), mes de traspaso entre empleos y nombres de empresa genéricos (`empresaDeEtapa` en `data.ts`). Se revisan todos los títulos del CV, no solo el más alto.
- **Javier: toqué tu `evaluar.ts`**: el filtro de periodos solapados es `overlap > 0` (antes `>= 0`, que juntaba dos periodos que comparten el mes de traspaso, caso r190) y usa `empresaDeEtapa` para elegir la empresa de cada etapa.
- `app/layout.tsx` llama a `connection()` antes de leer cookies: quita el error de `Date.now()` al prerenderizar.

**Sigue pendiente (necesita la key de Vercel, admin o a Javier)**
- 2, 3, 4, 9 y 11 de la sección 2. Al probar el agente en vivo, mirar en la ficha que las líneas pasan por «Checking now» y «Done»: si se quedan en «Waiting its turn» hasta el final, el agente no está escribiendo las líneas CHECKING/DONE.
- 10 (agente de ElevenLabs) y 13 (variables de Vercel, más `AGENTE_PARALELO` si se quiere otro tope). La 12 ya está: `0004_verificaciones` aplicada en el proyecto `fast-check` de Supabase.
- Decisiones abiertas: `contact_reveal` (visto bueno de Javier), idioma del agente de voz, contestar respondiendo al correo.

**Probado en vivo con la key (12-12-2026, 19:15–19:25)**
- Juez de logros (`npm run perfil-demo`): demo-adornado saca el logro como partial; demo-falso, 5 false.
- Agente verificador, en local, con los IDs de la cuenta (verificador «Verificador de CV», entorno `verificador-cv`, vault «Nova (hackathon)»):
  - Diego S. (PDF de demo pegado como texto): 2 logros, 9 consultas, 1 min. Escribe las líneas CHECKING/DONE y la ficha las enseña bien.
  - Kevin M. (ejemplo de la red con mentiras): etapa crítica en Quantiva Consulting, 14 consultas, 7 min. La búsqueda de Nova (`search_execute`, `search_results`) daba timeouts y errores 500/503 en ese momento; el agente reintentó, siguió por la web y lo dejó en unverified explicando por qué. No marcó la empresa como false porque no pudo leer el historial.
- Sin probar todavía: búsqueda de emails y `contact_reveal` (pendiente del OK de Javier), correo real por Resend y `agente-guardar`.
