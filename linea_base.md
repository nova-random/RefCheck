# Factchecker de candidatos: línea base (fase de diseño)

> Documento de referencia común para el equipo del hackathon. Todavía no hay nada construido. Se distingue entre **decidido** (lo ha confirmado el equipo) y **propuesto** (pendiente de validar).

## Problema
La IA ha roto el reclutamiento y el networking. Los candidatos adaptan o inventan su CV con IA para encajar en cada descripción de oferta, y la empresa que contrata no tiene una forma barata de saber qué es verdad. La idea viene propuesta por Nova, que organiza el reto, y la consideran válida para él.

## Usuarios y quién paga
- **Empresa A:** contrata, es cliente y paga por verificar candidatos. **Decidido.**
- **Empresa B:** donde trabajó el candidato antes. Si es cliente, aporta los datos de sus exempleados y a cambio puede verificar a sus propios candidatos. **Decidido.**
- **Candidato:** puede subir de forma voluntaria su CV, su vida laboral, la verificación con Nova Recruiter y los contactos de confianza que pueden verificarle. **Decidido.**

## Entradas
- El CV del candidato y la oferta de la empresa A.
  - En el MVP, el CV se sube a mano.
  - En el pitch se vende la integración con ATS como Greenhouse, aunque **no será real** en el MVP. **Decidido.**
- Los datos de empleados de la empresa B, si es cliente.
- El perfil público en Nova Recruiter (por MCP).
- La vida laboral de la Seguridad Social, opcional y la sube el candidato.
- Contactos aportados por el candidato, opcional.

## Flujo

### Check 1: ¿trabajó en B en esas fechas? (decidido)
Cascada de fuentes:
1. **B es cliente:** se comprueba contra sus datos de empleados. Es la fuente más fuerte.
2. **B no es cliente:** se comprueba contra el perfil público en Nova Recruiter, que cuenta como fuente de verdad. El razonamiento: el CV se adapta a cada oferta, pero nadie cambia su LinkedIn por cada candidatura.
3. **Vida laboral, si el candidato la sube:** es fuente de verdad para empresa y fechas, aunque no dice el puesto ni su descripción.

### Check 2: ¿la descripción de cada puesto es cierta?
**Decidido:**
- Primero se comprueba contra los datos de B si es cliente.
- Si no, se cruza con excompañeros del mismo equipo y periodo, encontrados con Nova Recruiter.
- Si no se puede cruzar o nadie responde, el candidato aporta contactos que pueden verificarle.

**Propuesto, verificación por capas de la más barata a la más cara:**
1. Claude trocea la descripción en afirmaciones sueltas y comprobables.
2. Se compara cada afirmación entre CV, LinkedIn y oferta. Lo que está en el CV y en la oferta pero no en el LinkedIn se marca como sospechoso de estar adaptado a la oferta. Es la señal estrella de la demo.
3. Se comprueba si cada afirmación es plausible frente a los perfiles públicos de excompañeros del mismo equipo y periodo, sin preguntarles.
4. Solo para las 2 o 3 afirmaciones clave se hacen preguntas de sí o no a compañeros. Los que encuentra el sistema pesan más que los que aporta el candidato, y esos últimos tienen que pasar a su vez el check 1.
5. Lo que quede sin verificar se convierte en preguntas para la entrevista, generadas por Claude.

### Salida (decidido)
Un informe por cada afirmación, con tres estados según un umbral de confianza: **verificado / contradicho / sin fuentes**. «Sin fuentes» no es «falso»; protege a quien tiene carrera en el extranjero o como autónomo.

## Piezas de Nova
- **Nova Recruiter (MCP):** sirve a la vez de perfil público para comparar con el CV y de grafo para saber quién trabajó con quién, que se usa en el check 2.
- **Dataset del kit:** `historial_laboral` hace de base de datos de las empresas cliente, `relaciones` da quién conoce a quién y `empresas` las empresas.

## Monetización
- Las empresas pagan por cada verificación. **Decidido.**
- **Créditos (en diseño):** la empresa B gana créditos al aportar o confirmar datos de exempleados y los gasta en verificar a sus candidatos; quien no aporta datos los compra.
  - Propuesta de nombre: «créditos», no «tokens» ni «coins».
  - Propuesta antifraude: solo se ganan créditos cuando la respuesta coincide con otras fuentes, y cada empresa que verifica tiene una reputación.

## Restricciones y decisiones tomadas
- **RGPD:** se deja fuera del MVP. En la política de privacidad, el candidato acepta que la empresa B comparta sus datos con la plataforma.
- **La competencia no condiciona el diseño.**

## Alcance del MVP (propuesto, sin confirmar)
- **Caso principal:** una persona del dataset. Claude genera un CV contra una oferta de la empresa A y se le meten 2 o 3 mentiras. Se usa el dataset porque tiene la base de datos de B, el grafo de compañeros, la verdad conocida y cuenta como «uso real de los datos».
- **Segundo caso:** en vivo con Nova Recruiter por MCP, para cuando B no es cliente.
- **Pendiente de decidir:**
  - Si el CV de la demo sale del dataset, de Nova Recruiter o de ambos.
  - Comprobar qué devuelve el MCP de Nova: si trae fechas por puesto y descripciones, y si se puede buscar por empresa y periodo.
  - Arquitectura: si hay backend con la API de Claude o todo va en el navegador.

## Contexto del hackathon
- Entrega: domingo 13 de diciembre a las 15:30.
- Evaluación: 50 % MVP (funciona en directo, buen uso de Claude, uso real de los datos), 25 % negocio y 25 % pitch.
