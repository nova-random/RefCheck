# Plan: verificación agéntica línea a línea

> Diseño en `flujo_verificacion.md`, decidido el 12 de diciembre de 2026. Entrega: domingo 13 a las 15:30.

## Piezas, por orden de dependencia

Las piezas 1, 2 y 3 son independientes y pueden ir en paralelo. Las piezas 4 y 5 dependen de ellas, y la 6 cierra.

### 1. Estados y evidencia (código, sin red)
- Mostrar los cuatro estados en la ficha: verificado, dudoso, mentira y no verificado. Por dentro siguen siendo `verified / partial / false / unverified`. Tocar la etiqueta y el color en `candidate-profile`.
- Regla: un check sin `sources` no puede tener otro estado que «no verificado».
- Línea crítica en «no verificado»: marca roja y primera pregunta de la entrevista.
- Tests en `evaluar.test.ts`.

### 2. Caché de verificaciones (código, sin red)
- Nuevo `lib/cache-verificaciones.ts` sobre `kv.ts`. La clave es persona + empresa normalizada + tipo de línea + lo que dice el CV, y se guarda `{ estado, fuentes, en }`.
- Se reutiliza lo que salió verificado o mentira. Lo dudoso o no verificado se vuelve a mirar si tiene más de 7 días.
- Va después de `evaluarCv` y antes del agente.

### 3. Riesgo de adorno y líneas críticas (una llamada a Claude)
- Señales deterministas: solape de palabras con la oferta, incoherencias que ya salen en `checks.ts` (títulos, años, huecos) y logros con cifras redondas.
- Una llamada a Claude con salida estructurada (`messages.parse`). Entran el CV, el `enfoque`, los requisitos y las señales. Salen la nota de adorno (baja, media o alta) con sus motivos, y para cada línea si es crítica y por qué.
- El tope de críticas es 5, u 8 si el riesgo es alto. El reclutador puede cambiar una línea a crítica o no crítica en la ficha.
- Se mide con los 197 CV de `verdad.json` y `npm run eval`.

### 4. Agente en Managed Agents
- **Configuración:**
  - Un agente creado una sola vez (`ant apply` o un script de setup), con `claude-opus-5-5`.
  - Herramientas: `agent_toolset_20260401` con `web_search` y `web_fetch` activados, y `mcp_toolset` de Nova.
  - Una herramienta propia, `consultar_datos`, para que pregunte a nuestra base de datos.
- **Nova por OAuth:**
  - Script `scripts/nova-oauth.ts`: registra el cliente (`/oauth/register`), abre el navegador con PKCE, recoge el código en localhost, lo canjea en `/oauth/token` y crea en el vault una credencial `mcp_oauth`, con el token de renovación, para la URL del MCP.
  - Alguien del equipo inicia sesión una vez.
- **Por CV:**
  - Una ruta crea la sesión. Le pasa las líneas que siguen sin resolver y lo que ya dicen los datos, y pide un JSON con una entrada por línea: estado, fuentes y cita.
  - La ficha va consultando el estado hasta que la sesión termina.
- **Webhook:** una ruta `/api/agente/webhook` (verificada con `webhooks.unwrap`) responde a `consultar_datos` y, cuando llega `session.status_idle`, guarda el resultado.
- **Plan B:** si Nova falla a las 11:00, se usan respuestas de Nova guardadas en caché, avisándolo.

### 5. Referentes con aprobación (sobre `referentes.ts`, que ya existe)
- Solo para líneas críticas que sigan sin resolver.
- Filtro: al menos 6 meses de coincidencia y que ya no trabaje en la empresa actual del candidato. Se quedan los 2 mejores por puntuación. Para la gente que viene de Nova, se cruzan las fechas de sus puestos.
- Correo:
  1. `contact_reveal` de Nova.
  2. Apollo: interfaz `ProveedorCorreo` preparada y sin implementar, pendiente para después del MVP.
  3. El agente propone uno con su nivel de confianza.
- Pantalla de aprobación por candidato: a quién se escribe, el mensaje y los créditos. Se puede editar, quitar a alguien o aprobar.
- Los mensajes van a la bandeja de salida. El envío real solo a un compañero.

### 6. Unir todo y preparar la demo
- Al subir el CV corre todo de una vez: base de datos y caché, lo determinista, adorno y críticas, agente y referentes. La única pausa es la aprobación del reclutador.
- Los CV de ejemplo traen el resultado ya guardado.
- Caso estrella: el CV real de un compañero.
- Probar el flujo en local y en Vercel. Variables de entorno en Vercel: `ANTHROPIC_API_KEY`, `ANTHROPIC_WEBHOOK_SIGNING_KEY` e IDs del agente, del entorno y del vault. El webhook se registra en la Console de Anthropic.

## Lo que necesitamos del equipo
- Iniciar sesión en Nova una vez en el navegador con la cuenta del hackathon (pieza 4). Nova ha confirmado que podemos usar su MCP desde nuestro backend.
- Registrar el webhook en la Console de Anthropic, que solo se puede hacer desde ahí, y guardar el secreto.
- El CV real de un compañero que acepte salir en la demo.
