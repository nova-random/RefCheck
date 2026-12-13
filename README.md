# RefCheck

Contrasta un CV con la red profesional en segundos y di a quién preguntar.

1. **Claude lee el CV** (PDF o texto) y extrae lo que afirma: empresas, puestos, fechas y años de experiencia (`src/lib/claude.ts`).
2. **Un chequeo determinista lo cruza con los datos de Nova** (`src/lib/checks.ts`), sin IA, y cada hallazgo cita la fila que lo respalda:
   - ¿la empresa existe en el registro?
   - si el candidato está en la red: ¿coinciden puesto y fechas con su historial y los años con los que declaró?
   - la trayectoria en sí: solapamientos, huecos, fechas imposibles y ascensos demasiado rápidos;
   - **quién puede confirmarlo**: personas que trabajaron en esa empresa a la vez, y si el candidato las conoce directamente o a dos saltos.
3. **Claude redacta el informe**: resumen, riesgos, preguntas para la entrevista y un mensaje corto para pedir confirmación al referente más cercano.

## Vídeo

[![Vídeo promocional de RefCheck](docs/pitch/refcheck-promo-poster.jpg)](docs/pitch/refcheck-promo-draft.mp4)

[Ver el vídeo promocional](docs/pitch/refcheck-promo-draft.mp4) (92 s, en inglés): el problema, cómo se añaden puestos, las fuentes con las que contrasta cada línea del CV, el detalle de una línea, muchos CVs comprobándose a la vez y Claude respondiendo "How are the CV checks going?" con el MCP de RefCheck.

## Arrancar

```bash
npm install
cp .env.example .env.local   # y pon tu ANTHROPIC_API_KEY
npm run dev
```

Con clave, la lectura del CV tarda unos 5-6 s (texto o PDF) y el informe unos 8 s más, que se carga después de mostrar el chequeo. Las dos llamadas usan Claude Opus 5.5 con esfuerzo `low`: con `medium` el informe tardaba 18 s sin mejorar.

Sin clave funcionan los CV de ejemplo (se generan a partir del dataset, con o sin mentiras inyectadas), pero no hay lectura de PDF ni informe de Claude.

## Evaluación sin IA

`npm run eval` genera, para las 192 personas del dataset con 2 o más etapas, su CV honesto y otro con 4 mentiras (puesto inflado, fechas estiradas 18 meses, empresa inventada y 4 años de más), y pasa el chequeo a los dos. Mide el chequeo determinista sobre los datos ya estructurados, no la lectura del CV por Claude.

| | Candidato de la red | Candidato externo |
|---|---|---|
| CV honestos con veredicto «Consistente» | 192 de 192 | 192 de 192 |
| CV con mentiras con veredicto «Alto riesgo» | 192 de 192 | 0 de 192 (16 «Revisar») |
| Puesto inflado detectado | 190 de 190 | 0 de 190 |
| Fechas estiradas detectadas | 184 de 184 | 5 de 184 |
| Empresa inventada detectada | 192 de 192 | 192 de 192 |
| Años inflados detectados | 192 de 192 | 16 de 192 |

Lectura: con miembros de la red el chequeo es fuerte, pero es circular (las mentiras se miden contra el mismo historial del que salen). Con externos solo pilla la empresa inventada: ahí el valor es la lista de personas que pueden confirmar cada etapa.

## Datos

`data/` es el dataset sintético del hackathon (Nova): 200 personas, 788 etapas laborales, 655 empresas inventadas y 415 relaciones. No hay datos personales reales.

## Licencia

Propietaria, todos los derechos reservados. Ver [LICENSE](LICENSE).
