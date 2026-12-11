# GF-CARDANO-006 — Primera liquidación financiera atómica

**Resultado:** exitoso (`observed_and_checked`), 13/13 comprobaciones. Evidencia del devnet privado, no de red pública. Fecha local: 10 de diciembre de 2026, 23:27 ART (11 de diciembre, 02:27 UTC).

## Identificación y reproducibilidad

- Transacción: `d7bd96b00781f29ff8f87a0b332e80283ced288ae240511c35a308e187806fc3`; bloque 2530, slot 4321.
- Policy ID: `7475cde65a1a2baff104c2e2222c236794b2d1d762c7fc32951d9c42`.
- Blueprint SHA-256: `81f7eedbeb58312aed7d36268a3a28e3ee6e75bf889716aca36549a5db23bcd4`.
- Parámetros guardados SHA-256: `bd543207ceaaba5a772e685354cea7feacd115a72d3656b3a113f90192cc15be`; sin diferencias reportadas en los campos comparados.
- Script Plutus V3 parametrizado: 11.223 B; SHA-256 `ebd96932a65238a639bbd8b2f59dc02cfe4b9343e252809c38176dc4a4f5d166`.
- CBOR firmado SHA-256 informado: `bdb33ca9d7821c2119330d7421fde91e94e648211e3df35938834daa7607a0c8` (no se recibió el CBOR íntegro para recomputarlo).
- Evidencia: `runs/project-settlement-2026-12-11T02-27-04-601Z.json`; SHA-256 calculado sobre el archivo recibido: `cab87c6e009b410b23f9b62968cf3de208d7d52ff370371d5c6a3eb4282ed6d6`.
- Red local, magic 42. API informa protocolo 11.0 en parámetros y 12.0 en bloque; discrepancia no resuelta.
- Modo: inline witness, autoridad y financiador coincidentes; destinatario distinto. Depósito experimental por estado de 5 ADA, no mínimo medido.

## Estado e invariantes

| Variable | Antes (ADA) | Después (ADA) |
|---|---:|---:|
| Aportado | 20 | 20 |
| Desembolsado | 0 | 12 |
| Reembolsado | 0 | 0 |
| Disponible | 20 | 8 |
| Necesidad aprobada | 12 | 12 |
| Necesidad pagada | 0 | 12 |
| Depósitos técnicos | 30 | 35 |
| Custodia total | 50 | 43 |

Se cumple C = D + R + S = 12 + 0 + 8 = 20 y 0 ≤ P = 12 ≤ L = 12. La salida del compromiso contiene 13 ADA (8 de principal + 5 de depósito). La necesidad, el registro de órdenes y el recibo contienen 5 ADA cada uno; los otros tres estados no se consumieron. La salida de pago contiene 12 ADA y el tag de liquidación, sin NFT ni script de referencia.

Entradas normales: 25 + 5 + 5 + 47,724500 = 82,724500 ADA. Salidas normales: 13 + 5 + 5 + 5 + 12 + 41,774198 = 81,774198 ADA. Diferencia: 0,950302 ADA, exactamente la comisión. Colateral declarado: 1,425453 ADA (150 % de la comisión); entrada de 10 ADA no consumida en una transacción válida. La salida de retorno de colateral es condicional, no una salida ordinaria adicional.

## Identidades

| Vector | Blake2b-256 |
|---|---|
| order | `383688a6a9717d93ec5d540b981d1c6263a30bade11a009a72a43e72f515c720` |
| receipt | `4c9f9730b0a38fd41b30b121817e3ef4f0f3b41a9f91a1ecec9de19480d2cdab` |
| content | `e487f3c1a89858f166e51ac34d558d9afc5bfab3326dde9be3dd5bad0b960451` |

Los tres hashes fueron recalculados sobre los vectores CBOR informados y coinciden. Se verificó también que las entradas y referencia de lectura coinciden con las salidas históricas de los experimentos anteriores, así como los tres SHA-256 de evidencias encadenadas. Esto verifica consistencia de los archivos; no constituye una consulta independiente al nodo desde el entorno de análisis.

## Presupuestos declarados e indexados

| Ejecución | CPU | Memoria |
|---|---:|---:|
| Spend compromiso (ancla) | 810.583.082 | 1.932.994 |
| Spend necesidad | 55.265.410 | 148.479 |
| Spend registro de órdenes | 60.516.364 | 156.867 |
| Mint recibo | 42.644.391 | 122.960 |
| Total | 969.009.247 | 2.361.300 |

Las sumas coinciden con MeshJS. El ancla representa 83,65 % de CPU y 81,86 % de memoria. Los valores son presupuestos declarados e indexados, no medición independiente de consumo efectivo. El tamaño firmado es 13.382 B (81,68 % del límite 16.384 B); quedan 3.002 B. CPU: 9,69 % del máximo; memoria: 14,31 %.

## Comisión y latencia

| Componente | Lovelace |
|---|---:|
| Fijo | 155.381 |
| 44 × 13.382 B | 588.808 |
| Ejecución (redondeo superior de 206.112,5767087) | 206.113 |
| Total | 950.302 |

| Etapa | ms |
|---|---:|
| parameterize | 76.113 |
| readProject | 17.55 |
| build | 578.74 |
| sign | 20.388 |
| submit | 19.099 |
| indexerObservationAfterSubmit | 1010.642 |
| submitToIndexerObservation | 1030.118 |

La observación por indexador incluye sondeo; no es finalidad. Una muestra por operación no permite estimar p95/p99 ni capacidad de concurrencia.

## Comparación acumulada

| Operación | Bytes firmados | Comisión ADA | CPU (M) | Memoria (M) |
|---|---:|---:|---:|---:|
| Transferencia basal | 290 | 0,168141 | 0 | 0 |
| Apertura | 12.129 | 0,733667 | 180,557 | 0,548 |
| Compromiso | 12.276 | 0,743851 | 215,784 | 0,568 |
| Necesidad | 12.652 | 0,797982 | 393,494 | 0,997 |
| Liquidación | 13.382 | 0,950302 | 969,009 | 2,361 |

Comisiones del recorrido financiero: 3,225802 ADA (excluye transferencia basal y faucet); 26,88 % del primer desembolso de 12 ADA. No es una tasa general de GrantFlow: incluye costos de apertura reutilizables y un único escenario de bajo importe. Los 35 ADA técnicos no son comisión; su recuperación todavía no está implementada. No utilizar fondos reales.

## Hallazgos y siguientes pruebas

1. La ejecución atómica 1×1 funciona con el blueprint 04-F y el contrato de datos utilizado. No demuestra todavía comportamiento adversarial ni escalabilidad.
2. El tamaño sigue siendo la restricción más cercana en esta muestra. Medir reference scripts (incluyendo depósito, publicación, costo de referencia y recuperación) antes de extrapolar a lotes grandes.
3. Replay: una repetición sobre esta necesidad totalmente pagada puede fallar por exceder su saldo antes de probar el registro de órdenes. Diseñar control positivo con fondos y necesidad remanentes, mismas condiciones y distinto order_id; comparar con intento de identidad duplicada sobre sucesores actuales. No confundir con reenvío de la misma transacción ni reutilización de entradas consumidas.
4. Concurrencia: se consumen compromiso, necesidad y predecesor del registro de órdenes; PROJECT se lee. Medir conflictos de entradas, cambios de raíz, reintentos y fan-out del indexador. No se midieron aún consultas ni costo SQL del indexador.
5. Probar financiadores separados, firmas múltiples, lotes 2×2 y escalamiento por topología; medir costos y límite efectivo del ledger. Comparación PostgreSQL pendiente.
6. Instrumentación: emitir resumen compacto por consola, preservar JSON íntegro y distinguir fallos de evaluación, envío, observación y comprobación. No repetir una operación solo por truncamiento de terminal.
7. No se modificó el contrato para este experimento; no se probó recuperación de capital, depósitos mínimos, finalidad ni producción. El caso utiliza una orden construida experimentalmente, no la integración completa AE/GM/SP.
