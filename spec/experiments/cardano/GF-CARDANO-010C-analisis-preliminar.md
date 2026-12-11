# GF-CARDANO-010C — Análisis preliminar (abierto)

Fecha: 2026-12-11. Entorno: Yaci DevKit, magic 42, MeshJS 2.0.1 según la línea experimental. No hay firma ni envío.

## Evidencia y resultado

- `runs/multi-party-evaluation-2026-12-11T11-57-50-096Z.json`
- SHA-256: `03398bbf5295ca71e00275675be77724b2cfad4ef3fa35421325c0938042e4b7`.
- Estado: `build_failed_pending_attribution`; `TxBuildError`, `TX_TOO_LARGE`, `details.cause = parts`, `size = 16917`, `maxTxSize = 16384`.
- Exceso: 533 bytes (3,2532 %). Fallo en `balance` / `balanceRound` / `buildList`, sin llamadas observadas a `TxBuilder.evaluate`. No se conserva CBOR candidato; no se puede identificar todavía la fórmula de tamaño de MeshJS ni verificar el tamaño firmado definitivo. CPU, memoria y comisión definitiva no observadas.
- Construcción hasta error: 85,301 ms; no es latencia Plutus. Snapshots de proyecto y tres billeteras idénticos antes/después. Proyecto inicial coincide con 010B. Se recalcularon hashes de 010A y 010B, tres vectores Blake2b-256 y la proyección económica de nueve líneas a partir de los datums de 010B.

## Matriz, ADA

| Financiador | N009 | N010 | N011 | N012 | Total |
|---|---:|---:|---:|---:|---:|
| A | 1 | 2 | 0 | 1 | 4 |
| B | 2 | 0 | 3 | 3 | 8 |
| C | 0 | 2 | 2 | 2 | 6 |
| Total | 3 | 4 | 5 | 6 | 18 |

La orden define ocho entradas de script (tres compromisos, cuatro necesidades y predecesor), una entrada de pago de gastos, una referencia PROJECT, nueve estados sucesores previstos, cuatro pagos y tres firmantes. Se prevén nueve redeemers, no se observaron sus presupuestos. El estado efectivo conserva 32 ADA disponibles y 105 ADA de depósitos, 137 ADA de custodia.

## Descomposición independiente de 009B (CBOR real sin firma)

| Componente | Bytes |
|---|---:|
| Cuerpo | 2156 |
| Entrada del mapa de testigos de script V3 (clave 7, incluye envoltura) | 11228 |
| Entrada del mapa de redeemers (clave 5, incluye envoltura) | 508 |
| Encabezado mapa de testigos y envoltura exterior | 4 |
| Total sin firma | 13896 |
| Diferencia de tamaño firmado reportada | 207 |
| Total firmado reportado | 14103 |

El script interno observado tiene 11220 bytes, el CBOR aplicado reportado 11223. El campo 7 de 009B representa 79,61 % del tamaño firmado reportado. Si el constructor de 010C contabiliza el mismo testigo, explicaría aproximadamente 66,37 % de sus 16917 bytes; no es una descomposición medida de 010C.

## Hipótesis y próximos pasos

1. Leer la implementación instalada de `balance`, `balanceRound` y el cálculo de tamaño para distinguir estimación de partes, tamaño serializado y reserva de firmas. No modificar parámetros ni dependencias.
2. Usar reference scripts (CIP-33) como contraste manteniendo ORDER-006, nueve líneas, mismos estados financieros y contrato parametrizado. La instalación del UTxO de referencia será una operación separada y debe registrarse su depósito y comisión, sin alterar la custodia de GrantFlow. El input de referencia extra puede alterar el contexto y el costo de ejecución.
3. Proyección orientativa: 16917 - 11228 + 36 = 5725 bytes, bajo supuesto de sustituir exclusivamente testigo por una referencia de ~36 bytes; no es una medición ni garantía de admisión. Precio base de referencia informado 15 lovelace/byte frente a 44 por byte transaccional. Aproximación de ahorro variable ~0,324 ADA si se mantienen los demás costos. Solo 11220 bytes a 4310 lovelace/byte equivalen a 48,3582 ADA; la salida real de referencia exige calcular el mínimo completo con overhead, no reutilizar depósito fijo de 5 ADA. Capital inmovilizado no equivale a comisión.
4. Revisar la complejidad de GrantFlow: `authenticate_participant` recorre las líneas por cada participante; `economic_line` busca dos participantes por línea; los sucesores y pagos se buscan en las salidas y los seguidores buscan ancla y redeemer. No extrapolar CPU desde dos muestras. Medir por participantes, líneas y salidas separadamente; distinguir fan-out off-chain, contención de entradas compartidas y costos on-chain. No hay datos SQL ni p95/p99.

Referencias: https://cips.cardano.org/cip/CIP-33 y https://developers.cardano.org/docs/learn/core-concepts/fees/.

No dividir la orden para declarar éxito, no aumentar maxTxSize ni cambiar max_lines para acomodar esta prueba. Dictamen todavía abierto: límite reportado en constructor reproducido en una ejecución, no rechazo del nodo ni prueba de inviabilidad del contrato. No se ejecutó una nueva transacción desde el entorno de auditoría. Commit pendiente de revisión de alcance y archivos locales.
