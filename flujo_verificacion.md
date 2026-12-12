# Flujo de verificación línea a línea (propuesta)

> Complementa `linea_base.md`. Describe cómo se verifica un CV contra los datos de `data/` con un agente orquestador. Todavía no está construido.

## Resumen

Se sube un CV en PDF. Un orquestador lo parte en líneas comprobables y lanza un verificador por línea, todos a la vez. Cada verificador pregunta primero a la empresa; si la empresa no está en la red, busca testigos y les escribe; si no hay nadie, lo dice.

## Paso a paso

1. **Subida del PDF.** Claude lo lee y saca las afirmaciones: cada etapa (empresa, puesto, fechas), cada logro y cada título. Esto ya existe (`extraerClaims` en `src/lib/claude.ts`).
2. **Reparto.** El orquestador lanza un verificador por afirmación, en paralelo.
3. **Pregunta a la empresa.** El verificador abre el registro de esa empresa en `data/registros_empresas/` y busca a la persona. Tres salidas:
   - la empresa contesta y coincide: línea verificada;
   - la empresa contesta y no coincide: línea desmentida o matizada, con la cita literal del registro;
   - la empresa no está en la red, o solo comparte fechas y puesto: hay que buscar personas.
4. **Búsqueda de testigos.**
   - Quién estuvo allí: personas de `data/historial_laboral.json` que trabajaron en esa empresa con fechas que se solapan con las del candidato.
   - Cuál es el mejor: en `data/relaciones.json`, si el candidato conoce a esa persona y cómo de cercana es. Primero quien le conoce; entre ellos, quien coincidió más tiempo o fue su responsable.
   - Además, los testigos que nombre el propio candidato.
5. **Correo al testigo.** Una pregunta concreta sobre esa línea. La línea queda «pendiente de respuesta».
6. **Sin registro ni testigo.** La línea queda «sin comprobar», con el motivo (por ejemplo, la empresa no consta en `data/empresas.json`).
7. **Cierre.** El orquestador junta los resultados, detecta incoherencias entre líneas (solapes, años que no cuadran) y da el veredicto del CV.
8. **Respuesta del testigo.** Cuando contesta, se relanza solo el verificador de esa línea y cambia su estado.

## Qué decide el agente y qué no

- **Sin IA, dentro de las herramientas:** comparar fechas y puestos.
- **Con el agente:** leer y juzgar texto (un logro frente a la evaluación de la empresa, un cargo frente al feedback de un compañero) y elegir el siguiente paso.

Herramientas previstas: consultar el registro de una empresa, buscar testigos y redactar el correo.

## Qué datos se usan

| Archivo | Para qué |
|---|---|
| `data/registros_empresas/` | La respuesta de cada empresa: puesto, fechas, evaluaciones, logros y feedback |
| `data/historial_laboral.json` | Quién coincidió con quién, para encontrar testigos |
| `data/relaciones.json` | Si el candidato conoce al testigo y cuánto |
| `data/empresas.json` | Si una empresa existe |
| `data/respuestas.json` | Nombre y datos de cada persona |

No se usan durante la verificación:

- `data/cvs/verdad.json`: es la hoja de soluciones, solo para medir después si el agente acertó.
- `data/cvs/cvs.json`: los otros 197 CV, para pruebas en lote.

## Límites

- El historial propio del candidato no se toma como verdad: la verdad la dan las empresas y los testigos.
- Los testigos solo salen del kit: 112 de las 788 etapas tienen uno.
- Los testigos son ficticios y no contestan solos: en la demo su respuesta se simula o la da alguien de la sala.
- Los correos de la demo van a una bandeja de salida visible en la aplicación, no se envían.
- Toda consulta a una empresa o a un testigo parte del consentimiento del candidato.
