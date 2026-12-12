# Contexto para seguir el hackathon

Resumen del trabajo hecho antes en otra sesión, para retomarlo aquí. Fecha: viernes 11 de diciembre de 2026, por la noche.

## El evento (fuente: `Nova_Hackathon_The_Challenge.pdf` de la organización)

- **Reto:** «Build AI solutions that help people connect professionally». Título del evento: *Reinventing Networking in the AI Era*.
- **Áreas que proponen:** redes sociales con IA (porque LinkedIn no funciona), nuevos tipos de eventos con IA, nuevos tipos de comunidades, agentes que conectan, aconsejan o gestionan, mentoring, redes dentro de las empresas, otras formas de encontrar trabajo (prácticas, perfiles manuales) o idea propia.
- **Horario:** la oficina cierra el viernes a las 23:00 y el sábado a las 22:00; abre el sábado y el domingo a las 9:00.
- **Domingo a las 15:30 se para de construir y se entrega:**
  1. un producto que funcione, con enlace al repo;
  2. hasta 5 diapositivas: problema, usuario, producto, negocio y siguientes pasos;
  3. un vídeo de 1 minuto por si falla la demo en directo.
- **Demo:** 5 minutos más 3 de preguntas, **en directo**.
- **Criterios del jurado:**
  - **50 % MVP:** que funcione en directo, profundidad técnica, buen uso de Claude y **uso real de los datos**.
  - **25 % negocio:** problema y usuario claros, quién paga, por qué y por qué ahora.
  - **25 % pitch:** historia clara, demo en directo y ajustarse al tiempo.
- **Jurado:** Javier Vadillo (Karumi), Ramón y Cristian (Nova) y Eduardo (Claude Community Madrid).

## Los datos

- **Dónde:** `../datos/kit_hackathon_networking/`, con un Excel y los mismos datos en `csv/` y `json/`. Lee primero `LEEME.md`.
- **Son sintéticos:** trayectorias reales anonimizadas, con respuestas simuladas. Cualquier cifra se da como «X de 200», y con menos de 20 casos se cuentan casos, no porcentajes. No es una validación.
- **Tablas:**
  - `respuestas`: 200 personas y 26 preguntas;
  - `historial_laboral`: 788 etapas;
  - `empresas`: 655, todas inventadas;
  - `relaciones`: 415 pares, válidos en los dos sentidos;
  - `cuestionario`: qué significa cada columna.
- **Claves para unirlas:** el `id` de la persona (R001…) enlaza respuestas, historial y relaciones; `empresa_id` enlaza con empresas. Las respuestas a P26 contienen ids de empresa (E001…).
- **Preguntas abiertas más ricas:**
  - P9: reto;
  - P11: a quién busca;
  - P12: qué le frustra;
  - P13: qué ha probado;
  - P17: herramienta ideal;
  - P22b: en qué puede mentorizar;
  - P25: qué le hace contestar a un desconocido.
- **Entrevistas simuladas:** 80 personas tienen P19 = «Sí». Con `prompt_entrevista.txt`, Claude hace de esa persona. Lo que diga es una hipótesis, no una prueba.

### Lo que ya vimos (todo sobre 200 personas)

- **Satisfacción con la red:** 2,5 de 5 de media. 100 la puntúan con 1 o 2.
- **Conexiones útiles:** unas 3 cada tres meses.
- **LinkedIn:** lo usan 169, pero solo 20 dicen que es su canal más útil. El más útil son los **antiguos compañeros** (63).
- **Lo que buscan (P10):**
  - cambiar de trabajo: 80;
  - aprender de su sector: 62;
  - encontrar mentor: 62;
  - conseguir clientes: 55.
- **Lo que ofrecen (P22):** las 200 pueden mentorizar y 109 pueden presentar a gente de su red.
- **Mensajes de desconocidos:** 34 reciben más de 20 al mes.
- **Mensajes que parecen de IA:** 91 los reciben a menudo o casi siempre.
- **Qué les hace contestar (P25), patrón que se repite:** que les presente alguien de confianza, una petición pequeña y concreta, o que se note que han leído lo suyo.
- **Disposición a pagar:** 100 no pagarían, 81 pagarían algo ellos mismos (la mayoría como mucho 30 € al mes) y 19 solo si paga la empresa.
- **Recruiters:** hay 8 (columna `rol_actual`).

### La red de relaciones

- 291 de 415 relaciones son débiles y solo 1 es fuerte. En 196 no se pedirían ayuda.
- 143 llevan más de un año sin hablar, y 40 de ellas más de tres.
- Cada persona tiene unas 4 conexiones de media, y 15 no tienen ninguna.
- **Caminos cálidos:** 191 personas nombran empresas objetivo en P26, 253 distintas en total. Solo 13 tienen un conocido directo trabajando en una de ellas, y 19 más uno a dos saltos. 126 de esas empresas no tienen a nadie del dataset que haya trabajado allí.
- **Duda pendiente para la organización:** con el historial (misma empresa y fechas solapadas) salen 86 pares de excompañeros, pero solo 29 aparecen en `relaciones`. Puede que nuestra regla no sea la suya, o que sean lazos latentes que nadie ha registrado.

### ¿Cuántos pares tienen interés para las dos partes?

Depende de cómo se defina. Con reglas propias sobre P10, P22, P23 y P26, y sobre 19.900 pares posibles:

| Definición | Pares mutuos | Personas con al menos uno |
|---|---|---|
| Laxa | 4.249 (21 %) | 200 de 200 |
| Estricta (misma ciudad, misma área, más seniority para mentorizar, contratación real) | 294 (1,5 %) | 144 de 200 |
| Estricta sin «conocer gente de mi ciudad» | 203 (1 %) | 124 de 200 |

Lo que se mantiene con cualquier definición:
- **El interés mutuo se concentra.** El 10 % de personas con más pares acapara entre el 39 % y el 47 % de todos los pares mutuos.
- **Lo mutuo es casi siempre transaccional:** trabajo frente a contratar, y clientes frente a proveedores.
- **La mentoría casi nunca es mutua**, y aun así es de lo que más se pide.
- **El interés de un solo sentido es mucho más frecuente:** 1.413 pares con las reglas estrictas.

Conclusión: no hay un número verdadero. Hay que fijar una definición, validarla con unos 20 pares etiquetados a mano y enseñar a quién deja fuera cada regla.

## Nova Recruiter (MCP)

- Ya está configurado para esta carpeta como `nova-recruiter`, apuntando a `https://staging-parallax.preview.novatalent.com/recruiter/mcp`. Para iniciar sesión: `/mcp`.
- Es un buscador de candidatos sobre más de 800 millones de perfiles públicos: busca personas y hace listas. Los datos de la encuesta no están ahí. Funciona en staging, con pago en modo de prueba de Stripe.

## Estado del equipo

- **Estamos atascados eligiendo problema.** Para desatascarnos:
  1. Leer 5 filas de preguntas abiertas por persona (10 minutos).
  2. Escribir una frase cada uno, sin producto: «Para [quién], cuando [momento], el problema es [X]; lo sabemos porque [fila]» (5 minutos).
  3. Ponerlo en común: un minuto por persona, los demás solo preguntan (10 minutos).
  4. Votar con tres puntos por persona (5 minutos).
  5. Probar el problema ganador con dos entrevistas simuladas (10 minutos).
- **Candidato propuesto: el seguimiento** (que la relación no se enfríe después de conocerse).
  - **A favor:** de 121 relaciones que empezaron en eventos o comunidades, solo 7 han hablado este mes, 85 llevan más de seis meses sin hablar y en 56 no se pedirían ayuda. Hay 19 personas que lo mencionan por su cuenta (búsqueda por palabras clave, seguramente se queda corta), 10 de ellas en la herramienta ideal. Ejemplos: R030, R037 y R040.
  - **Riesgos:**
    - que parezca spam o un mensaje de IA (P25 dice qué hace contestar);
    - cómo enseñar «días después» en una demo en directo (se puede comprimir el tiempo usando `desde` y `ultimo_contacto` de relaciones);
    - de dónde sale lo que se habló.
  - R110 lo resume: quiere «reconectar sin que parezca que voy solo a pedir trabajo».
- **Copiloto de evento:** no es lo mismo que el matching. El matching decide con quién hablar. El copiloto ayuda durante el evento: a quién acercarse ahora, cómo empezar, cuándo moverse y qué apuntar después. El seguimiento sería su «después». Los datos no tienen información de asistencia a eventos.

## Material de apoyo

- `../kit/`: kit del equipo, en inglés.
  - `04-team-decision-kit.md`: protocolo de decisión y rúbrica.
  - `05-api-data-runbook.md`: cómo revisar una API o un dataset.
  - `06-eval-kit.md`: cómo demostrar que funciona.
  - `templates/`: `CLAUDE.md`, `LOG.md` y `CONTRACTS.md`.
  - Aviso: `07-pitch-template.md` sigue el formato de otro hackathon. La entrega de aquí son 5 diapositivas: problema, usuario, producto, negocio y siguientes pasos.
- **Regla de privacidad:** en este repo no entra nada de fuera de `hackathon-nova/`.
