# GF-CARDANO-008 — Autorización del financiador

**Estado:** diseño e implementación experimental; ejecución y atribución pendientes.

## Hipótesis y alcance

En el perfil 04-F, un débito requiere que el financiador autenticado figure en `tx.extra_signatories` (`settlement_participants.ak`, función `debit`). Un pagador de fee o un destinatario no sustituyen esta autorización. Se evalúa el script parametrizado ya activo en devnet magic 42, no la autenticidad criptográfica de testigos ni la validación completa del nodo. No se firma, no se envía, no se financia ni se modifica el contrato.

Se reutiliza la orden inédita ORDER-005 del control 007C R2, el mismo predecesor, compromiso, necesidad, raíz y destinatario, con importe de 3 ADA. Estado inicial: aportado 20, pagado 15, saldo 5, necesidad pendiente 3, depósitos 50 ADA. Si se liquidara: pagado 18, saldo 2, necesidad satisfecha, depósitos 55; exclusivamente hipotético.

| Caso | Firmante requerido solicitado al builder | Esperado |
|---|---|---|
| positive | financiador (coincide con opener) | evaluación exitosa |
| missing_funder | ninguno | fallo de Spend del ancla |
| recipient_only | destinatario distinto del financiador | fallo de Spend del ancla |

## Procedimiento

Desde `off-chain/`: `node experiments/authorization-evaluation.mjs`. Requiere las evidencias 003–007C R2 en las rutas originales y el entorno local intacto. Se coteja el SHA-256 exacto de R2, el blueprint, la cadena de evidencias y los snapshots de proyecto y billetera, antes y después de cada caso. Se bloquean submit y top-up; se usa `topUpCollateral:false`. Los tres candidatos son alternativos, nunca sucesivos. Se guarda evidencia nueva en `runs/authorization-evaluation-*.json`, incluso ante errores.

## Criterios de aceptación (antes de ejecutar)

1. Control positivo construido después de evaluación observable y con presupuestos positivos.
2. Ambos negativos llegan al evaluador y presentan fallo estructurado de Scalus en Spend[0] del script esperado; no basta un fallo de construcción.
3. Auditar los CBOR de la primera llamada de cada caso: mismos inputs, referencias, mint, redeemers, datums y outputs económicos; identificar diferencias de signatarios (clave 14 del cuerpo), fee/change, colateral y demás campos derivados. Confirmar que el financiador no fue añadido implícitamente por el SDK, que el ancla corresponde a Spend[0] y que los presupuestos iniciales permiten evaluación comparable. Si cambian otras condiciones relevantes, no atribuir el fallo automáticamente a autorización.
4. Snapshots iguales y cero firmas/envíos. Si cualquier negativo se construye, investigar antes de concluir; jamás enviarlo. Si el positivo falla o los errores no son clasificables, resultado inconcluso.
5. El estado automático `differential_observed_pending_attribution` es provisional; no equivale a aprobación. Los logs genéricos no prueban por sí solos el predicado exacto que falló.

## Limitaciones y próximos pasos

El pagador, opener y financiador coinciden; no hay testigos criptográficos. La separación de autoridades y la exigencia de todas las firmas en lotes multifinanciador quedan para 009. Las autorizaciones de apertura y registro, cambios de destinatario y elegibilidad de categoría son pruebas distintas, aún no cubiertas por este diseño. No se prueba la semántica completa de GM ni su integración con SP. Comparar el evaluador local con una evaluación independiente del nodo posteriormente.

Arquitectura: se conserva 04-F. Fan-out: se observan llamadas al builder, no se mide el total de consultas proveedor/indexador. SQL: sin planes ni cardinalidades observadas. Latencia: mediciones individuales, no p95/p99. Concurrencia: mismo predecesor y estados, candidatos seriales; no ensayo de contención. Complejidad: misma topología 1×1, no extrapolar. El código reutiliza la estructura probada de 007C R2 como copia experimental, pendiente de extraer infraestructura común cuando se estabilice la serie; no se cambia el script histórico. No se ejecutó MeshJS/Aiken/Yaci en el entorno de preparación.
