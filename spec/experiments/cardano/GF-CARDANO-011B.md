# GF-CARDANO-011B — Comparación controlada inline/reference

Fecha: 2026-12-11. Devnet Yaci magic 42. Línea base: 010C-R2, publicación 011A. Dictamen: evaluación local pareada satisfactoria, sin envío ni firma; aceptación de ledger del uso de referencia pendiente.

## Evidencia y método

- `runs/reference-script-comparison-2026-12-11T12-40-07-580Z.json`
- SHA-256: 3769697cabb8c26f295afac8b8132d981c539f199e99d1dd922926150f3d7be0
- ORDER-007: B aporta 1 ADA y C 2 ADA a EQUIPMENT-009; C cubre depósito y comisión externos. Misma definición, entradas, firmantes B/C, recibo, pagos y datums; comparación sobre estado idéntico.
- Se verificaron los 18 tamaños y SHA-256 de las serializaciones, los dos hashes de cuerpo Blake2b-256, tres vectores Blake2b-256, los hashes de 010B, 010C-R2 y 011A y los cinco fingerprints antes/después. Se comparó el script del witness con el script publicado, byte por byte, y su hash Plutus V3.
- Candidato inline: `dd683e88fc6b488beb727470c4aa7d57129dfd6d89560762a67016996cd7453c`.
- Candidato reference: `f8441b14e2365805643d902231e1e1c894cf5af2be6e35fbb15559793e7e890d`.
- Referencia: `8420024e760f67390bab1b7ba3177d22a4f684280e4ac6b7f3b4bb92fbc3e1c9#0`.

## Resultados

| Métrica | Inline | Reference |
|---|---:|---:|
| CBOR sin firma | 13896 | 2704 |
| Tamaño con testigos provisionales | 14103 | 2911 |
| Cuerpo | 2156 | 2192 |
| Witness del script (entrada de mapa incluida) | 11228 | 0 |
| Redeemers y envolturas | 512 | 512 |
| Comisión calculada (lovelace) | 1084560 | 761755 |
| Memoria | 3509607 | 3525920 |
| CPU | 1472157700 | 1476690301 |
| Construcción (ms) | 634.265 | 341.456 |
| Evaluaciones (ms) | 387.670 / 31.398 | 43.164 / 41.751 |
| Serializaciones | 9 | 9 |

La reducción es 11192 B (80.5412%); +36 B por referencia, -11228 B por witness. Campos del cuerpo diferentes: 1 (solo cambio), 2, 11, 16, 17, 18. Datos de los cinco redeemers iguales, presupuestos diferentes solamente en spend:4. El cuerpo referencia PROJECT y el UTxO auxiliar, no consume este último. Los candidatos tienen entradas por 79013664 lovelace; salidas financieras y de pago por 54000000, cambio de 24929104/25251909 y comisión de 1084560/761755. La operación es hipotética; no se modificó la custodia de 137 ADA ni los 21 estados.

| Redeemer | Mem inline | Mem ref | CPU inline | CPU ref |
|---|---:|---:|---:|---:|
| spend:0 | 190941 | 190941 | 76967446 | 76967446 |
| spend:1 | 195135 | 195135 | 79592923 | 79592923 |
| spend:2 | 199329 | 199329 | 82218400 | 82218400 |
| spend:4 (C, ancla) | 2754586 | 2770899 | 1166407027 | 1170939628 |
| mint:0 | 169616 | 169616 | 66971904 | 66971904 |

El incremento total de 16313 memoria (+0.4648%) y 4532601 CPU (+0.3079%) se concentra en el ancla. Las dos evaluaciones de cada modo informan presupuestos iguales dentro de ese modo. La referencia adicional modifica el contexto; el efecto exacto por función no se ha trazado. No se puede concluir que sea únicamente el acceso a PROJECT.

## Economía

| Componente (lovelace) | Inline | Reference |
|---|---:|---:|
| 155381 + 44 × tamaño con testigos provisionales | 775913 | 283465 |
| ceil(mem × .0577 + cpu × .0000721) | 308647 | 309915 |
| Residuo atribuible a referencia | 0 | 168375 |
| Total | 1084560 | 761755 |

El residuo coincide con 11225 × 15 (estructura script_ref, no los 11220 bytes internos). Ahorro por bytes 492448; sobrecosto ejecución 1268; ahorro neto 322805 lovelace (29.7637%). Amortización de la comisión efectiva de publicación 662393: ceil(662393/322805)=3 operaciones equivalentes, suponiendo comisiones calculadas efectivamente aceptadas y parámetros estables. A dos operaciones resta 16783 lovelace; a tres ahorro neto 306022. Excluye costo de oportunidad del depósito 49.383980 ADA, recuperación, mantenimiento y disponibilidad. No se incurrió en comisiones de liquidación en 011B.

## Auditoría técnica y límites

24 lecturas instrumentadas de alto nivel (21 fetchAddressUTxOs y tres REST); no es conteo HTTP total. Costos SQL, cardinalidades, p95/p99, concurrencia y finalidad pendientes. Construcción 46.17% menor en esta muestra, pero inline se ejecutó primero y la primera evaluación fue mucho más lenta: calentamiento y orden confunden el efecto. Medir repeticiones contrabalanceadas, frío/caliente y separar instrumentación. La referencia es compartida en lectura pero puede desaparecer si D consume su salida. No se firma ni envía; no se acredita aceptación real del ledger para reference spending/minting ni costo definitivo firmado. Persiste la discrepancia previa REST 11.0 / bloque 12.0.

## Siguiente

011C reproduce ORDER-006 de 010C-R2, 3 financiadores, 4 necesidades, 9 líneas, 18 ADA, usando exclusivamente la referencia ya publicada. Verificar definición completa y estado antes de evaluar, sin firma ni envío. No cambiar contrato, límites ni atomicidad. Evaluar recursos y distinguir saturación de error de construcción. 011D sólo tras auditoría del candidato.
