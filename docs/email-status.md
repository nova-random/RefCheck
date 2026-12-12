# Estado del correo a referentes

Estado a 12-12-2026, 18:45. Probado de punta a punta en producción (https://random-rosy-five.vercel.app).

## En una línea

Funciona: "Ask referees" envía el correo por Resend, llega al buzón, el referente responde desde su enlace (chat o voz) y la respuesta aparece en la ficha del candidato, leída frase a frase.

## Cómo va el circuito

1. En la ficha del candidato, **Ask referees** elige a los excompañeros que pueden confirmar lo que el CV no deja claro (`src/lib/referentes.ts`).
2. Cada invitación sale por la API de Resend (`src/lib/correo.ts`) con un enlace firmado a `/witness/<token>` (`src/lib/testigo.ts`).
3. El referente abre el enlace, habla con el asistente por voz o por escrito y cuelga.
4. La página llama a `POST /api/witness/reply`. La ficha marca al referente como **Replied** y muestra cada frase como *Confirms* o *Contradicts* junto a la línea del CV.

Las respuestas al correo **no** se leen. La única forma de contestar es el enlace, y el correo lo dice.

## Configuración en Vercel (Production)

| Variable | Valor | Para qué |
|---|---|---|
| `RESEND_API_KEY` | (secreta) | Clave de la cuenta de Resend |
| `CORREO_REMITENTE` | `Fast check <fastcheck@envios.locu.site>` | Remitente. `envios.locu.site` ya está verificado en esa cuenta de Resend |
| `CORREO_REDIRIGIR` | `j.borrallof@gmail.com` | Modo demo: **todos** los correos van a este buzón |
| `APP_URL` | `https://random-rosy-five.vercel.app` | Base del enlace del referente |

Cualquier cambio en estas variables necesita un **Redeploy** de producción.

## Modo demo (redirección)

Las direcciones de los referentes se deducen del patrón `nombre.apellido@empresa` y no están confirmadas. Por eso `CORREO_REDIRIGIR` manda todo a un solo buzón. Cada correo redirigido lleva el destinatario real en el asunto:

> [Demo · for Claudia P. <claudia.p@motoria.com>] A quick question about your time at Motoria

- **Para cambiar el buzón de la demo:** edita `CORREO_REDIRIGIR` y haz redeploy.
- **Para enviar a los referentes de verdad:** vacía `CORREO_REDIRIGIR`. Solo tiene sentido con direcciones reales; las deducidas probablemente rebotan.
- **Remitente:** no volver a `onboarding@resend.dev`. Con ese remitente Resend solo entrega al email de su propia cuenta, y el resto falla con "You can only send testing emails to your own email address".

## Prueba hecha hoy

| Paso | Resultado |
|---|---|
| Subir el CV de Beatriz V. a *Backend developer* | Candidata `083dv92h` |
| Ask referees | 2 invitaciones (Claudia P. y Xosé Manuel R.), "Sent to j.borrallof@gmail.com" |
| Registro de Resend | Las 2 en **Delivered** |
| Responder como Xosé desde su enlace, por escrito | `POST /api/witness/reply` → 200, "Your answers were sent to the hiring team." |
| Ficha de la candidata | Xosé en **Replied**. "Ella era técnica de RR. HH., no directora de marketing y personas" marcado como **Contradicts** en *Directora de marketing y personas* |

La invitación de Claudia P. sigue abierta en el buzón de la demo para probarla en directo.

## Datos de prueba en producción

En *Backend developer* quedan tres candidatas de estas pruebas. Se pueden borrar si molestan:

- Beatriz V. `ba5od4pt`
- Beatriz V. `083dv92h` (la de la tabla)
- Daniela C. `0hsr7zs3`, que no generó invitaciones porque los datos ya cubren todo lo que habría que preguntar

## Pendiente

- **Correos a referentes reales:** hace falta tener sus direcciones de verdad y vaciar `CORREO_REDIRIGIR`.
- **Remitente propio:** si se quiere un dominio de Fast check en vez de `envios.locu.site`, hay que añadirlo y verificarlo en Resend (registros SPF, DKIM y MX) y cambiar `CORREO_REMITENTE`.
