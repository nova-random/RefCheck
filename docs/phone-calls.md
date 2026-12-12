# Llamada al referente: el momento wow de la demo

Estado a 12-12-2026, 23:30 (mlaina). El código está hecho y probado en local con claves falsas. Faltan la tabla en Supabase, el número de Twilio importado en ElevenLabs y una variable en Vercel.

## Ficheros de la demo

- Oferta: `data/postings/product-manager.pdf` (Product Manager, Customer Experience, en Random). Lo imprescindible es haber liderado un equipo de Customer Success, que es justo lo que Daniela adorna. Se rehace desde `product-manager.html` (el comando está arriba del todo del HTML).
- CV: `data/cvs/demo/CV_Daniela_C.pdf`.

Para el ensayo: sube la oferta como posición nueva, añade el CV y mira que la línea de Nova Talent sale como crítica.

## Qué pasa en la demo

1. Abres a **Daniela C.** (posición Data analyst). Su CV dice que fue **Head of Customer Success** en **Nova Talent** (oct 2024 – feb 2026). En realidad era **Customer Success Manager** en el equipo de **Cristian**, CPO de Nova Talent.
2. El motor ve que el puesto no cuadra con su historial y pide referencias (solo, si la línea es crítica, o con **Ask referees**).
3. Cristian recibe el **correo** con su enlace **y además una llamada**: el agente de voz le llama al número guardado en la base de datos. A los demás referentes (los de Marenta Hoteles) solo se les manda el correo.
4. El agente hace **como mucho 3 preguntas**: cómo coincidieron, qué hacía Daniela y con qué puesto, y de cuándo a cuándo. No dice antes lo que pone el CV.
5. Mientras dura, la tarjeta de Cristian dice **On the phone**. Al colgar, la transcripción entra como cualquier respuesta: **Answered on the phone**, con el puesto marcado como Contradicts y la frase de Cristian.

Si no contesta o salta el buzón: **Didn't pick up** y **Call again**. Si la llamada no arranca: **Call failed**, con el motivo.

## El número

- Nadie lo escribe en la app y no está en git: vive en la tabla `telefonos_contacto` de Supabase (migración `supabase/migrations/0007_telefonos_contacto.sql`). Solo se llama a quien está en esa tabla.
- En la app solo se ve oculto («+34 ··· ··· 366»).
- Para cambiarlo (por ejemplo, el de alguien del jurado antes de presentar), desde la raíz del repo, con `.env.local` (que tiene `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY`):

  ```bash
  npm run telefono -- R201 "+34 600 111 222"
  ```

  `npm run telefono -- R201` dice qué número hay ahora (oculto). R201 es Cristian en `data/respuestas.json`.

## Pasos para dejarlo listo

1. **Supabase**: aplicar `0007_telefonos_contacto.sql` en el proyecto `fast-check` y guardar el número con `npm run telefono`.
2. **Twilio**: cuenta de pago y un número.
3. **ElevenLabs** → Agents → Phone numbers → *Import number* → Twilio: el número, el **Account SID** y el **Auth Token**. Asignarle el agente de los referentes (`ELEVENLABS_AGENT_ID`).
4. Copiar el id del número importado en ElevenLabs (empieza por `phnum_`; no es el SID de Twilio que empieza por `PN`) a `ELEVENLABS_PHONE_NUMBER_ID` en Vercel, y **Redeploy**.
5. **Prompt del agente** (máximo 3 preguntas): `ELEVENLABS_API_KEY=... ELEVENLABS_AGENT_ID=... npx tsx scripts/elevenlabs-agente.ts`. Cambia también la voz de la página del referente.
6. **Daniela con los datos nuevos**: en *My jobs*, el botón para volver a las posiciones de ejemplo. Hay que hacerlo antes de cada ensayo: a un referente solo se le pregunta una vez.

## Variables

| Dónde | Qué |
|---|---|
| ElevenLabs (al importar el número) | Account SID y Auth Token de Twilio |
| Vercel | `ELEVENLABS_PHONE_NUMBER_ID` (nueva); `ELEVENLABS_API_KEY`, `ELEVENLABS_AGENT_ID`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (ya están) |

En la app no hay ninguna variable de Twilio.

## Datos que han cambiado

- `data/empresas.json`: Nova Talent (E901).
- `data/respuestas.json`: Cristian (R201), CPO en Nova Talent. Daniela C. (R107): su trayectoria cuenta la etapa en Nova Talent.
- `data/historial_laboral.json`: la etapa 4 de Daniela pasa de Hotel Pinfalia a Nova Talent (Customer Success Manager); Cristian, CPO desde 2023.
- `data/relaciones.json`: Daniela y Cristian, excompañeros (Cristian era su responsable).
- `data/registros_empresas/E305.json` (Hotel Pinfalia): Daniela solo como directora desde marzo de 2026.
- `data/cvs/verdad.json` y `scripts/cvs/contenido.json`: el CV de Daniela dice «Head of Customer Success» en Nova Talent.
- `data/cvs/demo/CV_Daniela_C.pdf`: rehecho con Nova Talent.

## Sin probar todavía

- Ninguna llamada real.
- Que el agente se porte bien por teléfono con la herramienta `registrar_respuesta`, que es de navegador. Por teléfono nadie la recibe y no hace falta: la respuesta sale de la transcripción.
