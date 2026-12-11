# GF-CARDANO-010C — Evaluación de liquidación de nueve líneas

## Objetivo

Construir y evaluar sin firma ni envío una orden atómica con tres compromisos y cuatro necesidades, usando el mismo script inline de los ensayos anteriores. No alterar contratos, parámetros ni modelo económico. No reiniciar Yaci. No crear fondos ni nuevas billeteras. Se conserva la evidencia de cualquier resultado, incluido fallo de construcción.

| Financiador | 009 | 010 | 011 | 012 | Total ADA |
|---|---:|---:|---:|---:|---:|
| A | 1 | 2 | 0 | 1 | 4 |
| B | 2 | 0 | 3 | 3 | 8 |
| C | 0 | 2 | 2 | 2 | 6 |
| Total | 3 | 4 | 5 | 6 | 18 |

Orden ORDER-006; namespace GRANTFLOW-DEVNET. Nueve líneas canónicas por commitment_id y obligation_key. C es el ancla por su ID menor; C también paga comisión y depósito desde saldo externo. Tres firmantes requeridos (no firmas realizadas). Cuatro salidas de pago distintas, una por obligación aunque compartan destinatario. Ocho entradas de script (tres compromisos, cuatro necesidades, predecesor de órdenes), nueve redeemers con mint, raíz de lectura, una entrada externa y colateral separado. Nueve salidas de estado, cuatro pagos y cambio externo. Identidad y contenido calculados independientemente con serialización Plutus, contrastada con vector 009B. Límite explícito actual del contrato: 16 líneas por orden; nueve están dentro de ese límite, no implica que quepan en una transacción.

Estado hipotético si una futura ejecución se confirma: A 0, B 0, C 14 ADA disponibles; total aportado 50, desembolsado 36, saldo 14, depósitos 110, custodia 124. No cambia el estado en esta fase. No dividir la orden para lograr aceptación.

## Ejecución

Desde off-chain: `node experiments/multi-party-evaluation.mjs --evaluate-devnet`.

Evidencia `runs/multi-party-evaluation-*.json`. Comparar hash de 010B, snapshots antes/después del proyecto y tres billeteras, candidatos CBOR y errores del evaluador. `built_pending_size_review` no implica aceptación de ledger. `build_failed_pending_attribution` no demuestra por sí solo límite de Cardano: determinar fase y causa; si hay candidato medirlo y contrastar parámetros. Tamaño firmado estimado como unsigned +308 bytes (aproximación de testigos, no medición). Contrastar CPU/memoria con límites; no interpretar presupuesto de ejecución como latencia. La siguiente fase 011 comparará reference scripts con idéntica orden y estado si es posible. 010C no incluye prueba de firmas ni envío, ni garantiza finalización exitosa del SDK. No se cambia la atomicidad.

## Cierre y versión

Tras analizar 010C, documentar resultado incluso si el candidato no cabe. Revisar `git status --short`, seleccionar scripts, informes, planes y evidencias públicas específicas; excluir `.env`, secretos, billeteras privadas, dependencias y archivos ajenos. Revisar staged diff y crear commit antes de 011. Propuesta: `test(cardano): ampliar experimentos de cofinanciación y liquidación múltiple`. No afirmar que 010C liquidó fondos si solo fue evaluado.
