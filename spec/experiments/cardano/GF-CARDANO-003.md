# GF-CARDANO-003 — Apertura autenticada de proyecto

## 1. Objetivo y condiciones

Verificar la apertura de un proyecto GrantFlow en el ledger local Cardano y medir el costo de la operación con el script incluido como testigo (`inline_witness`). Línea base on-chain 04-F, Aiken 1.1.24, Plutus V3, MeshJS 2.0.1, Yaci DevKit local, network magic 42. Fondos exclusivamente experimentales. Sin cambios en los contratos ni en los parámetros entre intentos.

- Blueprint SHA-256: `81f7eedbeb58312aed7d36268a3a28e3ee6e75bf889716aca36549a5db23bcd4`.
- Parámetros guardados SHA-256: `bd543207ceaaba5a772e685354cea7feacd115a72d3656b3a113f90192cc15be`.
- Límite reportado: 16.384 bytes, 10.000.000.000 unidades CPU y 16.500.000 unidades de memoria por transacción.
- Los campos comparados de parámetros no presentaron diferencias. Persiste la discrepancia entre versión 11.0 de los parámetros y 12.0 del bloque; no se presume que sean equivalentes.

## 2. Evidencia y primer intento

Archivos originales, relativos a `spec/experiments/cardano/runs/`:

| Archivo | SHA-256 del archivo adjuntado |
|---|---|
| `project-opening-2026-12-11T02-04-01-904Z.json` | `5b8e2763009c910daaf37259ce343cdd71b967438e4991f727d5826c98eaf11a` |
| `project-opening-2026-12-11T02-08-12-311Z.json` | `a8666168f7f94d374ff6a4c166a611cd988a6f4ff36e62878733b0463457059a` |

Primer intento: error `EVALUATION_FAILED` en construcción, propósito mint, 10.287.964 steps y 37.065 unidades de memoria al abortar. No hubo firma ni envío de la apertura. El script aplicado medía 11.227 bytes. El CBOR contenía `Constr(0,[Constr(0,[hash]),índice])` para el parámetro de semilla. El tipo esperado en Aiken stdlib 4.0.0 es `Constr(0,[hash,índice])`. Se reemplazó `mTxOutRef` por `mConStr0([hash, índice])` sin modificar el blueprint. El segundo intento, con una billetera y semilla nuevas, fue aceptado. La evidencia respalda fuertemente el diagnóstico de incompatibilidad de serialización, aunque no es una repetición con la misma semilla.

Hallazgo GF-INT-001: corregido para este recorrido; pendiente generalizar los vectores de serialización y hashes, incluidas opciones, redeemers, identidades y contenido económico. No atribuir este error a saturación del ledger.

## 3. Segundo intento

- Inicio UTC: 2026-12-11 02:08:12.311; fin: 02:08:16.229.
- Tx: `d7e6ec068b80536221a73bbebe0ec08531e35a4d2cc543360910796ff61131c7`.
- Política: `7475cde65a1a2baff104c2e2222c236794b2d1d762c7fc32951d9c42`.
- Bloque 1400, slot 3191; `invalid=false`.
- Estados PROJECT, REGISTRY, ORDERS: índices 0, 1 y 2 de la transacción; cada uno contiene 5 ADA y un NFT propio. Cambio en índice 3.
- Las 10 comprobaciones registradas son verdaderas: validez, consumo de semilla, tres estados, tokens esperados, depósitos exactos, datums inline, ausencia de scripts de referencia en los estados, conservación, comisión coincidente y direcciones esperadas.

| Métrica | Transferencia GF-CARDANO-002 | Apertura GF-CARDANO-003 |
|---|---:|---:|
| Tamaño sin firmar (B) | 184 | 12.023 |
| Tamaño firmado (B) | 290 | 12.129 |
| Comisión (lovelace) | 168.141 | 733.667 |
| Construcción (ms) | 41,545 | 469,942 |
| Firma (ms) | 9,065 | 11,844 |
| Envío (ms) | 88,638 | 29,314 |
| Envío a observación (ms) | 1.102,704 | 1.038,624 |
| Capital técnico (lovelace) | 0 | 15.000.000 |

Script antes de aplicar parámetros: 11.103 B; después: 11.223 B. Tamaño firmado: 74,03 % del límite, margen 4.255 B. Presupuesto de CPU declarado por Mesh e indexado: 180.556.989 (1,81 % del límite); memoria: 547.506 (3,32 %). Estos son presupuestos declarados, no una medición independiente del consumo efectivo.

## 4. Contabilidad y comisión

En lovelace, 100.000.000 = 15.000.000 + 84.266.333 + 733.667. La entrada de colateral de 10 ADA no se consumió en la ejecución válida; `total_collateral=1.100.501`, y retorno de colateral especificado de 8.899.499 lovelace, aplicable al escenario de fallo de fase 2 pertinente, no al cambio ordinario. El valor declarado de colateral satisface el mínimo de 150 % de la comisión.

Comisión base = 155381 + 44 × 12129 = 689057. Componente de ejecución según los precios reportados: 547506 × 0,0577 + 180556989 × 0,0000721 = 44609,2551069; redondeo hacia arriba = 44610. Total = 733667 lovelace, coincide con el ledger. La comisión es 4,36 veces la de la transferencia basal; el tamaño, 41,82 veces. El componente base representa 93,92 % de la comisión. Los 15 ADA técnicos son capital inmovilizado, no comisión, y 5 ADA por estado es una elección del experimento, no el mínimo medido.

## 5. Hallazgos y próximos pasos

- GF-INT-001: frontera de serialización Aiken/Mesh; crear pruebas de conformidad y vectores conocidos. La apertura exitosa no valida la serialización de todas las variantes.
- GF-CARDANO-SIZE-001: tamaño dominante en apertura con testigo inline. Comparar con scripts de referencia, incluyendo despliegue, min ADA, costo de referencia y disponibilidad. No inferir que la liquidación presenta el mismo cuello de botella.
- GF-CARDANO-COST-001: comisión reproducida exactamente; medir costo marginal por operación, por línea y por participante, además de capital inmovilizado y colateral.
- GF-CARDANO-OBS-001: el indexador informó `required_signers: null`, aunque la apertura requiere el firmante y la construcción incorporó su guard. Contrastar posteriormente con CBOR firmado y una fuente independiente del nodo; no inferir ausencia de autorización a partir del campo del indexador.
- GF-CARDANO-OBS-002: una sola observación por operación, con sondeo del indexador y red local. No representa finalidad, p95, p99 ni rendimiento público. Repetir y medir bajo carga controlada.
- Mantener el proyecto abierto para registrar un compromiso real y, posteriormente, necesidades y liquidaciones. Conservar las referencias actuales y las claves de prueba fuera del repositorio. No reiniciar la red ni repetir operaciones con referencias obsoletas sin reconciliar su estado.
- El ciclo de recuperación de capital sigue sin implementar. No utilizar fondos reales. No hay todavía evaluación comparativa con PostgreSQL ni medición de costo SQL, concurrencia, fan-out del indexador o degradación de un sitio público.

Conclusión: apertura válida observada en el devnet con el contrato 04-F y la codificación corregida. La idoneidad global de Cardano para GrantFlow permanece abierta.
