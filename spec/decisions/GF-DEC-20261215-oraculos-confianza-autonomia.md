# GF-DEC-20261215 — Oráculos, procedencia y autonomía financiera

Fecha: 2026-12-15. Estado: criterio de diseño y comparación; no certificación de producción. Entrada de CORE-11A. Complementa GF-ECON-001/002 y GF-ARQ-001; no modifica sus requisitos.

## Contexto y decisión

«Cooperar no significa renunciar a la autonomía». El objetivo no es demostrar que PostgreSQL carece de atomicidad ni que Cardano elimina toda confianza. El objetivo es identificar las garantías de cada infraestructura para compartir derechos y liquidar obligaciones sin confundir equivalencia económica con equivalencia de custodia, autoridad o disponibilidad.

Un oráculo blockchain es un mecanismo que incorpora información externa al entorno de ejecución. La autoridad de cotización y el acreditador institucional son fuentes de información externa en GrantFlow; no se presupone un servicio adicional ni una red de oráculos. Un dato firmado acredita una declaración vinculada a una clave; su veracidad externa necesita otra justificación. Una cotización consentida puede ser una convención contractual válida sin representar el precio de mercado. Un hash prueba correspondencia con bytes, no la existencia de un depósito bancario. Un LLM puede ayudar a formular y contrastar hipótesis, pero no es un oráculo financiero autorizado ni fuente de verdad. El oráculo de pruebas (resultados independientes esperados) es un concepto distinto del oráculo blockchain. Reference es un modelo ejecutable, no un oráculo infalible.

## Fuentes y dependencias

| Hecho | Reference | PostgreSQL | Cardano objetivo |
|---|---|---|---|
| Capital | Hipótesis explícita | Atestación autorizada aplicada una sola vez por otro principal | Consumo y custodia de ADA nativa autenticados por ledger y validadores |
| Cotización | Hipótesis contractual | Declaración consentida y versionada | Dato consentido/autenticado y versionado; no verdad de mercado automática |
| Recuperación vencida | Transición hipotética | Sin nuevo consentimiento económico, pero requiere operador Execute | Ruta objetiva sin nuevo veto discrecional ni operador privilegiado indispensable |
| Pago | Resultado hipotético | Efecto contable; no prueba transferencia externa | Transferencia nativa confirmada en el ledger |
| Tiempo | Lógico | Logical o reloj observado por servidor | Intervalo de validez del ledger; comprobar conversión y resolución de slots |

La autenticidad de un dato, la facultad de su emisor, la vigencia, la unicidad y el hecho económico externo son controles distintos. Dos operadores reducen concentración de facultades pero no demuestran veracidad si ambos aceptan una atestación falsa. El principal institucional de PostgreSQL y las credenciales del runtime siguen dentro de la frontera confiable. No atribuir RLS financiero ni custodia externa por disponer de una transacción SQL.

## Consecuencias para Cardano

Identidad económica, credencial y destino físico son conceptos distintos. Debe existir correspondencia autenticada entre aportante, titular de devolución, beneficiario, destinatario y titular del depósito técnico. Una revisión o ampliación no reinicia consumos. La recuperación no requiere nuevas firmas discrecionales de partes ni un nuevo especialista terminal obligatorio; la disponibilidad de recursos técnicos, testigos y ledger sigue siendo condición material.

Conservar separados principal, depósitos técnicos, suplementos de salida, fees y colateral. Los suplementos entregados definitivamente al destinatario son costos/transferencias técnicas, no depósitos recuperables por defecto. Si una salida de 5 lovelace exige más ADA física, la diferencia no puede salir silenciosamente del principal ni aumentar los cuantos. No escalar el corpus para esconder un problema físico; cualquier vector escalado sería evidencia complementaria. Conservar la trazabilidad del titular y destino de cada cantidad. No confundir cierre financiero con desmantelamiento de estados ni destruir controles de irreversibilidad.

No se fija número de validadores. Redistribuir entre Mint y Spend ya exigidos es hipótesis de investigación; cualquier nueva dependencia debe ser evaluada. Un programa que excede el tamaño permitido o carece de margen suficiente no se declara desplegable por pasar tests sintéticos.

## Pendientes aceptados tras CORE-10

- Regresión de vector sobre 001–004: ejecución informada por Gisele, 12/12, Logical, PostgreSQL 17.12, cierre 20/7/13/0 y 44 cuantos; log `spec/acceptance/runs/GF-CORE-10C-final-vector-20261215T052806Z.txt`, SHA-256 `a232504de58112763dcefcc343fb557ac404eefabcfe03431316fd9e1db9ab66`. No se cuentan pruebas nuevas; verificar archivo en repositorio antes de acreditar la entrada.
- Recuperación autónoma en Cardano: acreditar sin operador privilegiado; distinguir de recuperación contable institucional.
- Veracidad externa de ingresos PostgreSQL y contrato de custodia: pendiente.
- Reconciliación inequívoca de acreditaciones no consumidas, consentimientos y configuración tras respuesta incierta: antes de integración pública.
- RLS financiero o excepción explícita y justificada, granularidad de lectura por proyecto/organización: antes de integración pública.
- Elegibilidad, autoridades económicas generales y órdenes Partitionable consentidas: permanecen en alcance objetivo.
- Rendimiento representativo bajo carga, fan-out interno (82/382 ejecuciones para 1/16 líneas del fixture), contención por proyecto, fallo físico/failover: pendientes; no inferir de los p95 SQL 5.444/9.884 ms que el sitio público está protegido.
- CORE-11/12/13 obligatorios; RF-ARQ-001 no acreditado.

## Evidencias de partida

CORE-10 commit `de3286598fb8da77498a60100c813725adc5994e`, resumen SHA-256 `e9aee4c57ceef6895698a95c1e263d87ca874dbda547931926eb9e02c6e3c173`, 614 pruebas distintas y 50 grupos SQL. GF-FIX-005B4B4C rechaza la composición terminal anterior por tamaño; próxima hipótesis `REDISTRIBUTION_WITHOUT_NEW_RETIREMENT_CREDENTIAL`. Ver `spec/experiments/cardano/GF-FIX-005B4B4C.md` y su resumen. Preservar históricos, incluso negativos.

## Convención documental para próximas conversaciones

Cuando una discusión produzca una decisión técnica, una hipótesis relevante, una distinción de garantías o un rechazo fundamentado, registrarla en Markdown en `spec/decisions/` (o enlazar al documento normativo existente si ya la contiene). Incluir fecha, estado (propuesta/decisión/evidencia), contexto, alternativas, consecuencias, pruebas disponibles, pendientes y referencias a commits/logs; distinguir explícitamente hipótesis de resultados. No duplicar toda la conversación, no inventar evidencia ni modificar decisiones históricas retrospectivamente. Incorporar la nota al delta/commit lógico correspondiente. No crear un incremento adicional sólo para documentación. Los cambios normativos requieren decisión explícita, no se aprueban por el mero hecho de escribir una nota.
