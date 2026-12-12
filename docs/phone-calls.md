# Llamar al referente por teléfono

Estado a 12-12-2026, 22:00 (mlaina). El código está hecho; falta la cuenta de Twilio de pago y tres variables en Vercel.

## Qué hace

En la ficha del candidato, cada referente tiene **Call them**:

1. El reclutador escribe el teléfono (`600 111 222` o `+34 600 111 222`; nueve cifras sin prefijo cuentan como España) y pulsa **Call now**.
2. El servidor pide a ElevenLabs que llame por Twilio (`POST /v1/convai/twilio/outbound-call`) con el mismo agente y los mismos datos que la página del referente con voz (`src/lib/variables-testigo.ts`). La llamada empieza en el idioma del referente.
3. Mientras dura, la tarjeta dice **On the phone** y la ficha mira cada 4 s cómo va (`GET /v1/convai/conversations/:id`).
4. Al colgar, la transcripción se lee como cualquier respuesta del referente (`responderReferente`): la tarjeta pasa a **Answered on the phone**, con cada frase como Confirms o Contradicts.
5. Si salta el buzón, comunica, no lo coge o no dice nada: **Didn't pick up**, con el motivo, y **Call again**. Si falla: **Call failed**.

ElevenLabs lleva el audio, así que Vercel no mantiene ninguna conexión abierta.

Código: `src/lib/llamada.ts` (con tests en `llamada.test.ts`), la acción `llamar` en `api/positions/[id]/candidates/[cid]/referees/route.ts` y la tarjeta `Referente` de `Ficha.tsx`.

## Seguridad

Igual que con el correo, solo suena un número si:

- está en `LLAMADA_PERMITIDOS`, o
- `LLAMADA_REDIRIGIR` está puesto: entonces **todas** las llamadas van a ese teléfono, sea cual sea el número escrito. Es el modo para la demo.

Si no, la ficha dice por qué no llamó y no sale nada.

## Pasos para dejarlo funcionando

1. **Twilio**: crear la cuenta y pasarla a pago (la prueba gratis bloquea el audio en tiempo real que usa ElevenLabs).
2. **Número**: comprar uno en Twilio, o verificar un móvil propio en *Verified Caller IDs* (con un caller ID verificado solo se puede llamar, no recibir).
3. **ElevenLabs** → Agents → Phone numbers → *Import number* → Twilio: el número, el Account SID y el Auth Token de Twilio. Asignarle el agente de los testigos (`ELEVENLABS_AGENT_ID`).
4. Copiar el **id** del número importado (no el número) a `ELEVENLABS_PHONE_NUMBER_ID`.
5. En Vercel (Production): `ELEVENLABS_PHONE_NUMBER_ID` y `LLAMADA_REDIRIGIR` (o `LLAMADA_PERMITIDOS`), y **Redeploy**.
6. Probar: abrir un candidato con referentes, **Call them**, cualquier número; suena el teléfono de `LLAMADA_REDIRIGIR`.

## Sin probar todavía

- Ninguna llamada real: falta la cuenta. Probado en local con claves falsas: el formulario, los números no permitidos, el error de ElevenLabs y los estados de la tarjeta.
- Que el agente actual (con `enable_auth` y la herramienta de navegador `registrar_respuesta`) se porte bien por teléfono. La herramienta es solo de navegador; por teléfono no hay quien la reciba y no hace falta, porque la respuesta sale de la transcripción.
- El coste por minuto a móviles españoles: mirarlo en la consola de Twilio. ElevenLabs incluye 15 min de llamadas al mes en el plan gratis.
