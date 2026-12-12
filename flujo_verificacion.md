# Flujo de verificación línea a línea

> Complementa `linea_base.md`. Decidido en la sesión de diseño del 12 de diciembre de 2026. Todavía no está construido: el plan de trabajo está en `docs/superpowers/plans/2026-12-12-verificacion-agentica.md`.

## Resumen

Al subir un CV, la verificación corre entera de una vez, sin botón. Primero se usa lo que ya sabemos (nuestra base de datos y el código determinista). Después, un agente en la nube revisa solo las líneas que siguen sin resolver, buscando en Internet y en LinkedIn a través de Nova. Las líneas críticas que tampoco se resuelven así pasan a referentes, con la aprobación del reclutador.

## Entrada y salida

- **Entrada:** las líneas del CV y el contexto del reclutador para el puesto (`enfoque` y requisitos de la oferta).
- **Salida:** un estado por línea, siempre con evidencia (la fuente y la cita literal o el enlace):

| Estado | Cuándo |
|---|---|
| **Verificado** | Al menos una fuente fiable lo confirma y ninguna lo contradice. |
| **Dudoso** | Coincide solo en parte: el puesto está un escalón por encima, las fechas se desvían unos meses, el logro está inflado, o las fuentes no se ponen de acuerdo. |
| **Mentira** | Una fuente fuerte contradice el núcleo de la línea: la empresa dice que no trabajó allí, el puesto es otro distinto, las fechas difieren en más de 12 meses, o un referente lo contradice con detalle. |
| **No verificado** | No hay ninguna fuente, ni a favor ni en contra. No significa que sea falso. |

- Sin evidencia no hay veredicto: una línea que no la tiene queda «no verificado».
- Ni «dudoso» ni «mentira» descartan al candidato: las dos generan una pregunta para la entrevista, citando la fuente.
- Por dentro el código mantiene `verified / partial / false / unverified`. La correspondencia es: verificado = verified, dudoso = partial, mentira = false y no verificado = unverified.

## Paso a paso

1. **Lectura del CV.** Claude saca las afirmaciones (`extraerClaims` y `trocear`). Ya existe.
2. **Nuestra base de datos primero (código, sin agente).** Para cada línea se buscan los registros de las empresas, el historial y las verificaciones anteriores. Las verificaciones anteriores se guardan en Redis (`kv.ts`), con la clave persona + empresa + tipo de línea + lo que dice el CV.
   - Se reutiliza, con su evidencia, lo que ya salió verificado o mentira.
   - Lo que salió dudoso o no verificado se vuelve a mirar si tiene más de 7 días.
3. **Chequeo determinista.** Se pasa por `evaluar.ts` y por el juez de logros. Ya existe.
4. **Riesgo de adorno.** Es una nota por CV con sus motivos, y el reclutador la ve:
   - el CV calca palabras y requisitos de la oferta;
   - los logros son genéricos e imposibles de comprobar (cifras redondas, sin contexto);
   - hay incoherencias internas;
   - hay diferencias con el perfil público.
5. **Líneas críticas.** Claude marca cuáles son críticas a partir del contexto del reclutador y explica el motivo en una frase. El reclutador puede cambiarlo con un clic. Hay un tope de 5 líneas críticas por CV, que sube a 8 si el riesgo de adorno es alto.
6. **Agente (Managed Agents, una sesión por CV).** Solo recibe las líneas que siguen sin resolver, con lo que ya dicen los datos.
   - Herramientas: búsqueda web, lectura de páginas y el MCP de Nova.
   - Devuelve un JSON con una entrada por línea: estado, fuentes y cita.
   - Las líneas no críticas se buscan con el agente, pero nunca pasan a referentes.
7. **Referentes (solo las líneas críticas que siguen sin resolver).** Se reutiliza `referentes.ts`.
   - Filtro determinista: al menos 6 meses de coincidencia en la empresa y que ya no trabaje en la empresa actual del candidato.
   - Puntuación: relación conocida y su fuerza, si era su responsable o del mismo área, cuánto tiempo coincidieron y seniority igual o mayor. Se quedan los 2 mejores por afirmación.
   - Correo, en este orden:
     1. `contact_reveal` de Nova;
     2. Apollo, conector opcional que queda pendiente para después del MVP;
     3. el agente propone uno, con su nivel de confianza, a partir del dominio y el formato de correos de la empresa.
   - **Aprobación del reclutador:** una por candidato. Ve a quién se escribe, el mensaje y cuántos créditos costará revelar los correos, y puede editarlo, quitar a alguien o aprobarlo todo. Sin esa aprobación no se revela ningún correo ni se envía nada.
8. **Cierre.** Si una línea crítica se queda sin fuentes después de todo, sale como «no verificado» en rojo y es la primera pregunta de la entrevista.

## Arquitectura

- **Orquestador:** es nuestro código en Next.js. Decide qué líneas pasan al agente y junta los resultados.
- **Agente:** corre en Managed Agents de Anthropic, que está en beta y se paga con los créditos normales de la API.
- **Nova:** el agente usa directamente el MCP `https://staging-parallax.preview.novatalent.com/recruiter/mcp`. Ese MCP solo acepta tokens OAuth: la API key `NOVA_API_KEY` devuelve 401 (probado el 12 de diciembre). Por eso alguien inicia sesión una vez y el token, con su renovación, se guarda en un vault de Managed Agents como `mcp_oauth`. Anthropic lo renueva solo.
- **Herramientas propias (consultar nuestra base de datos y, más adelante, Apollo):** Managed Agents avisa por webhook a una ruta de Vercel, la ruta responde y termina. No hace falta un worker siempre encendido.
- **En la ficha:** no se espera dentro de una sola petición. La ficha va consultando el estado hasta que la sesión termina.

## Demo y medición

- **En la demo todo es real.** Si mañana a las 11:00 Nova no funciona, se usan respuestas de Nova guardadas en caché, avisándolo.
- **Caso estrella:** el CV real de un compañero, porque con los CV sintéticos la búsqueda web no encuentra nada.
- **Mensajes:** van a una bandeja de salida visible. Solo se envía de verdad a un compañero, que contesta en directo.
- **Medición:**
  - Lo determinista y la nota de adorno se pasan por los 197 CV de `verdad.json`: distorsiones detectadas por tipo y falsos positivos en los CV veraces.
  - El agente se prueba con los 3 CV de demo y el del compañero.

## Qué datos se usan

| Archivo | Para qué |
|---|---|
| `data/registros_empresas/` | La respuesta de cada empresa: puesto, fechas, evaluaciones, logros y feedback |
| `data/historial_laboral.json` | Quién coincidió con quién, para encontrar testigos |
| `data/relaciones.json` | Si el candidato conoce al testigo y cuánto |
| `data/empresas.json` | Si una empresa existe |
| `data/respuestas.json` | Nombre y datos de cada persona |

`data/cvs/verdad.json` no se usa nunca durante la verificación: es la hoja de soluciones, solo sirve para medir.
