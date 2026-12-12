# Factchecker de candidatos: línea base

> Documento de referencia común para el equipo del hackathon. Se distingue entre **decidido** (lo ha confirmado el equipo) y **propuesto** (pendiente de validar). La sección «Estado actual (V0)» resume lo que ya está construido en el repo.

## Problema
La IA ha roto el reclutamiento y el networking. Los candidatos adaptan o inventan su CV con IA para encajar en cada descripción de oferta, y la empresa que contrata no tiene una forma barata de saber qué es verdad. La idea viene propuesta por Nova, que organiza el reto, y la consideran válida para él.

## Usuarios y quién paga
- **Empresa A:** contrata, es cliente y paga por verificar candidatos. **Decidido.**
- **Empresa B:** donde trabajó el candidato antes. Si es cliente, aporta los datos de sus exempleados y a cambio puede verificar a sus propios candidatos. **Decidido.**
- **Candidato:** no participa en el MVP. Al enviar su CV acepta la política de privacidad, que autoriza el uso de la herramienta, y no se le avisa de que se le está verificando. **Decidido.**

## Entradas
- El CV del candidato y la oferta de la empresa A.
  - Los CV se suben a mano o llegan desde el ATS.
  - La importación de **ofertas** desde páginas públicas de empleo es real. Los **candidatos** desde el ATS son simulados, salvo que haya una clave real de Greenhouse, Lever o Ashby. **Decidido.**
- Los datos de empleados de la empresa B, si es cliente.
- El perfil público en Nova Recruiter (por MCP).
- La vida laboral de la Seguridad Social, si la hay.

## Flujo

### Paso 0: verificar cada etapa (decidido, ya construido)
Se comprueba empresa, puesto y fechas de cada etapa del CV contra los datos disponibles. Es la base sobre la que van los checks siguientes.

### Check 1: ¿trabajó en B en esas fechas? (decidido)
Cascada de fuentes:
1. **B es cliente:** se comprueba contra sus datos de empleados. Es la fuente más fuerte.
2. **B no es cliente:** se comprueba contra el perfil público en Nova Recruiter, que cuenta como fuente de verdad. El razonamiento: el CV se adapta a cada oferta, pero nadie cambia su LinkedIn por cada candidatura.
3. **Vida laboral, si la hay:** es fuente de verdad para empresa y fechas, aunque no dice el puesto ni su descripción.

### Qué se valida primero (decidido)
- **Todos los candidatos tienen la misma prioridad.** No se ordena a unos por delante de otros.
- La oferta (y las notas del reclutador) deciden **qué partes de cada CV** se validan primero: Claude saca de ellas el `enfoque` y los requisitos críticos, y con eso se eligen las afirmaciones clave del CV.

### Check 2: ¿la descripción de cada puesto es cierta?
**Decidido:**
- Primero se comprueba contra los datos de B si es cliente.
- Si no, se pregunta a excompañeros del mismo periodo (ver «Contacto con referentes»).
- Si no hay a quién preguntar o nadie responde, la afirmación pasa a preguntas para la entrevista.

**Por capas, de la más barata a la más cara:**
1. Claude trocea la descripción en afirmaciones sueltas y comprobables. *Propuesto.*
2. Se compara el CV con el perfil público de Nova Recruiter. **Decidido por ahora** en versión reducida: solo cargo, empresa y fechas, porque la descripción del puesto en Nova suele venir vacía. Cuando el perfil traiga descripción, se comparan también las afirmaciones. Se revisará más adelante.
3. Se comprueba si cada afirmación es plausible frente a los perfiles públicos de excompañeros del mismo periodo, sin preguntarles. *Propuesto.*
4. Se pregunta a excompañeros por las afirmaciones clave. **Decidido** (ver abajo).
5. Lo que quede sin verificar se convierte en preguntas para la entrevista, generadas por Claude. **Decidido.**

### Contacto con referentes (decidido)
**Quién pregunta y a quién**
- Pregunta la plataforma, en nombre del reclutador, que firma los mensajes. Los mensajes se envían **de forma automática**, sin aprobación previa.
- **Nunca se contacta a nadie de la empresa actual del candidato.** Su etapa actual se verifica solo con los datos que haya.
- El mensaje dice quién pregunta (el reclutador y la empresa A), pero no para qué puesto ni que se está comprobando un CV.

**Qué se pregunta**
- Como mucho **3 afirmaciones por candidato**, elegidas por el `enfoque` de la oferta entre las que no se han podido confirmar con datos.
- A cada referente, como mucho **2 preguntas**, y solo sobre la etapa en la que coincidió con el candidato.
- Las preguntas son **abiertas**. Claude clasifica cada respuesta (confirma, contradice, matiza o no lo sabe) y **cita la frase del referente** para que la vea el reclutador.

**Cuándo una afirmación cuenta como verificada**
- Se pregunta a los **2 referentes más cercanos** por afirmación.
- **Verificada:** al menos uno confirma y nadie contradice.
- **Contradicha:** alguien contradice con detalle. No se descarta al candidato de forma automática: pasa a preguntas para la entrevista.
- **Sin respuesta en 48 horas** (con un recordatorio a las 24): la afirmación queda «sin fuentes» y pasa a la entrevista.

**Cómo se llega al referente, en este orden**
1. Si su empresa es cliente, a través de ella.
2. Si no, se revela su email en Nova Recruiter (`contact_reveal`, cuesta créditos) y el mensaje se envía **desde nuestra plataforma**.
3. Si no hay forma de contactar, la afirmación pasa a la entrevista.

**Coste**
- Topes por candidato: como mucho **6 contactos revelados** y **20 perfiles revisados**.
- Antes de revelar, se usa lo que no cuesta créditos: primero la empresa cliente y luego los referentes del dataset.
- Las cifras se fijan cuando midamos cuánto cuesta revelar un contacto.

**Fuera del MVP**
- Los contactos que aporta el candidato: no se le pide nada, porque no sabe que se le verifica.
- Cualquier incentivo para el referente que contesta. Los créditos son para la empresa B.

### Salida (decidido)
Un informe por cada afirmación, con tres estados según un umbral de confianza: **verificado / contradicho / sin fuentes**. «Sin fuentes» no es «falso»; protege a quien tiene carrera en el extranjero o como autónomo.

## Piezas de Nova
- **Nova Recruiter (MCP).** Probado el 12 de diciembre en staging:
  - **Excompañeros:** se puede buscar por empresa pasada, pero no hay filtro por fechas. Para saber quién coincidió en el tiempo hay que pedir los puestos de cada perfil (una llamada por perfil) y cruzar las fechas en nuestro código.
  - **Puestos:** trae fechas de inicio y fin, empresa, cargo y tipo de contrato. La descripción suele venir vacía.
  - **Contacto:** la búsqueda solo da la URL de LinkedIn. El email o el teléfono se revelan pagando, persona a persona, con confirmación explícita, y llegan a los pocos minutos.
  - **Canal Nova:** permite escribir sin revelar el contacto, pero solo con una campaña sobre una lista de perfiles y probablemente solo a miembros de Nova. No lo usamos.
  - **Créditos:** 300 en staging. Ninguna herramienta dice cuánto cuesta cada llamada.
- **Dataset del kit:** `historial_laboral` hace de base de datos de las empresas cliente, `relaciones` da quién conoce a quién y `empresas` las empresas. No tiene datos de contacto: en la demo, los referentes del dataset usan correos de prueba.

## Monetización
- Las empresas pagan por cada verificación. **Decidido.**
- **Créditos (en diseño):** la empresa B gana créditos al aportar o confirmar datos de exempleados y los gasta en verificar a sus candidatos; quien no aporta datos los compra.
  - Propuesta de nombre: «créditos», no «tokens» ni «coins».
  - Propuesta antifraude: solo se ganan créditos cuando la respuesta coincide con otras fuentes, y cada empresa que verifica tiene una reputación.

## Restricciones y decisiones tomadas
- **RGPD:** se deja fuera del MVP. En la política de privacidad, el candidato acepta el uso de la herramienta y que la empresa B comparta sus datos con la plataforma.
- **Arquitectura:** backend en Next.js con la API de Claude en el servidor.
- **La competencia no condiciona el diseño.**

## Estado actual (V0)
**Hecho:**
- Claude lee el CV (PDF o texto) y saca empresas, puestos, fechas y años de experiencia.
- Chequeo determinista contra el dataset: empresa, puesto, fechas, solapamientos, huecos y años inflados. Cada hallazgo cita su fila.
- Búsqueda de referentes en el dataset por empresa y fechas, ordenados por cercanía al candidato.
- Informe de Claude con riesgos, preguntas para la entrevista y un mensaje al referente.
- Posiciones: Claude saca requisitos y `enfoque` de la oferta y de las notas del reclutador.
- Importación real de ofertas desde páginas públicas de empleo; candidatos desde 11 ATS y portales, simulados salvo clave real.
- Evaluación sin IA (`npm run eval`) sobre 192 personas del dataset.

**Falta respecto a esta línea base:**
- Quitar la ordenación de candidatos por prioridad y usar el `enfoque` para ordenar las afirmaciones dentro de cada CV.
- Trocear la descripción en afirmaciones.
- Conectar Nova Recruiter: perfil público, excompañeros y revelado de contacto.
- Envío automático de preguntas a referentes, lectura de respuestas abiertas y los tres estados por afirmación.

## Pendiente de decidir
- **Demo:** qué se enseña del contacto con referentes. Opciones: todo simulado (Claude hace de los referentes del dataset), un envío real a alguien del equipo que contesta en directo con el resto simulado, o solo el mensaje redactado.
- **Coste de Nova Recruiter:** medir cuántos créditos cuesta revelar un contacto y lanzar una búsqueda, para fijar los topes.
- **Contacto con Nova:** confirmar que el uso del MCP desde nuestro backend está permitido y cómo se obtiene el token.

## Contexto del hackathon
- Entrega: domingo 13 de diciembre a las 15:30.
- Evaluación: 50 % MVP (funciona en directo, buen uso de Claude, uso real de los datos), 25 % negocio y 25 % pitch.
