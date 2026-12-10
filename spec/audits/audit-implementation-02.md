# GrantFlow — Auditoría interna de implementación 02

Fecha: 10 de diciembre de 2026. Estado: revisión estática preliminar, no certificación.

## Alcance y evidencia

Archivo revisado: `on-chain/validators/project.ak`, copia entregada de implementación 02 (761 líneas), SHA-256 `3c8a6ba8b77318736798243486539900b5cedbb413e0fc68b0b5468c4c1db218`. No se verificó que la copia local de la usuaria tenga ese hash. Contraste con SP/GM v0.2, contratos de integración y salida de `aiken check` suministrada: 50 pruebas propias y 7 del ejemplo aprobadas, sin errores ni advertencias. No se ejecutó el compilador ni un nodo desde esta auditoría. No se auditaron dependencias, código off-chain nuevo ni transacciones reales.

## Hallazgos

| ID | Prioridad | Evidencia, impacto y tratamiento |
|---|---|---|
| GF-A01 | Crítica para despliegue | `spend` (líneas 244–258 aproximadamente) solo autentica raíz abierta y registro; no existe gasto de compromiso, cierre ni devolución. El dinero bloqueado no puede recuperarse por actualizar el archivo: cambia el hash. No desplegar con fondos reales; implementar recuperación antes de exposición a usuarios. |
| GF-A02 | Alta | Líneas 162–171: `successor.value == root.value` y datum exacto impiden incrementar depósito técnico. Un incremento del mínimo ADA por tamaño o parámetro puede bloquear la recreación. Diseñar incremento controlado con contabilidad y titularidad explícitas, sin usar principal. |
| GF-A03 | Alta | Líneas 126–135: longitud de hash y categoría no prueban semántica de acuerdos ni soporte de reglas. `OpenProject` tampoco exige longitud del hash inicial. Antes de liquidar, definir perfil cerrado, representación verificable y rechazo de reglas obligatorias no soportadas. No afirmar conformidad GM-I07. |
| GF-A04 | Media, decisión de dominio | `terms.funder` debe firmar, pero no se exige que las entradas de dinero provengan de ese actor. El capital sí queda custodiado si el ledger acepta. Aportes patrocinados pueden ser legítimos; distinguir titular, aportante y pagador de costos si el negocio lo exige. No es un robo demostrado. |
| GF-A05 | Alta, calidad de evidencia | `registration_tx` (481–500) y segundo registro (697–724) son contextos sintéticos. Este último tiene solo 2 ADA en entradas y 104 ADA en salidas, sin retiros declarados; es inviable en ledger. Conservar prueba de predicado, construir fixtures equivalentes y agregar integración con balance, fee, colateral, testigos y ambos handlers. |
| GF-A06 | Media | 197,02 M vs 259,26 M CPU (+31,59 %): el segundo test calcula nombres adicionales, construye estados distintos y cambia entradas. `aiken check` mide el test completo. No atribuir diferencia al historial ni sumar pruebas como exUnits reales. Medir evaluación de transacción completa y variar un factor a la vez. |
| GF-A07 | Media | Cada registro consume raíz y crea sucesor. Registros simultáneos compiten; reconstrucción y consentimiento transaccional nuevo si cambian bytes firmados. Mantener inicialmente y medir conflictos, reintentos y latencia; evitar consumir raíz en liquidaciones ordinarias. |
| GF-A08 | Alta, integración | `commitment_token_name` deriva identidad de referencia raíz consumida; dos nuevos registros de igual negocio generan IDs distintos. Unicidad técnica no es idempotencia de una solicitud de ingreso ni unicidad económica de futura necesidad. Definir alcance, reconciliación y claves de obligación estables si se exige unicidad interna. No afirmar prevención de fraude externo. |
| GF-A09 | Media, gobernanza | Líneas 126–127: `opener` y `funder` deben consentir. La admisión está concentrada en clave de apertura; posible veto o pérdida de disponibilidad. Coincidencia de roles permitida si se acuerda explícitamente; separar facultades antes de generalizar. |
| GF-A10 | Alta para producción | Política aplicada parametrizada es identidad tecnológica. Actualizar contrato cambia política y dirección. No existe migración. Conservar separación de identidad lógica y tecnológica; decidir estrategia de actualización antes de custodiar fondos reales. |

## Evaluación de invariantes SP

- SP-I01 e I02: consistencia inicial verificada por predicados y pruebas; conservación durante toda la vida no implementada.
- SP-I03–I06: necesidades, liquidación, autorización de órdenes y replay pendientes.
- SP-I07: titular identificado; devolución aún no existe.
- SP-I08: registro exige mint y spend en una transacción; composición de ledger pendiente de prueba.
- SP-I09: registro exige raíz Open; cierre y demostración de cero custodia pendientes.
- SP-I10: identidad por política y activo ADA en este perfil; aislamiento multiinstancia pendiente de prueba real.

## Cinco criterios técnicos

Fan-out on-chain: no consultas externas; varios recorridos de entradas y salidas. SQL: no aplica a validadores; indexer no auditado. Latencia: no hay p95/p99 ni datos de confirmación. Concurrencia: raíz compartida en admisión; medir reintentos y efectos sobre firmas. Complejidad: sin lista de historial; costo dependiente del contexto y codificación de contadores, no demostrado empíricamente independiente de actividad acumulada.

## Puerta de continuación

Se puede continuar desarrollo experimental. No desplegar en producción. Antes de habilitar `settle`, especificar perfil de política verificable, identidad de necesidad vs obligación, autorización y agregación de pagos. Antes de probar con fondos no descartables, disponer de cierre y devolución, tratamiento de depósitos, recuperación o migración definida y pruebas de ledger. Añadir pruebas de registro sucesivo con misma topología, doble handler, raíz ajena, concurrencia, depósito insuficiente y reconciliación tras resultado desconocido. No se modificó el código en esta auditoría.

Referencias técnicas: https://aiken-lang.org/language-tour/tests ; https://aiken-lang.org/language-tour/bench ; https://developers.cardano.org/docs/developers/exchange-integrations/ ; https://developers.cardano.org/docs/learn/core-concepts/assets/ .
