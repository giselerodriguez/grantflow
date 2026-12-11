# GF-CARDANO-012B-P1 — Registro de compromisos

**Dictamen:** cuatro registros observados y comprobados en devnet; 72/72 controles del ejecutable. Auditoría independiente de las evidencias, no de finalidad de consenso.

Evidencia: `runs/saturation-commitments-2026-12-11T13-16-57-014Z.json`. SHA-256 `cf49be48c462dba1445b3f7f965353917061aa4c35c77999cdfc96c53879f1ef`. Continuidad verificada con P0, 011D y 011A mediante hashes de los archivos. No se solicitó faucet.

## Resultados

| Financiador | Hash | Bloque | Fee (lovelace) | Memoria | CPU | Build ms | Envío a observación ms |
|---|---|---:|---:|---:|---:|---:|---:|
| E | `bff27b51683d6fe5a81a5b7bb6ce75f6431ac4c12d33e377e6d21e8eaaf6493c` | 22866 | 426439 | 575210 | 219312854 | 477.693 | 1026.517 |
| F | `360faeaa1c09117f266edc3eaf2c140bb372bcfa022cb08ab7fa302f12a8b16d` | 22867 | 426007 | 571016 | 216687377 | 108.233 | 1022.573 |
| G | `5ebaf572cef81ba1da7a391288995968513afb5a6bf2ce37bd3c12e8e78629b3` | 22869 | 426439 | 575210 | 219312854 | 132.593 | 1022.226 |
| H | `f3fd8c5da53b678c14f3d35488ae4345b43e5860b946f7859604510e379d1e97` | 22870 | 426007 | 571016 | 216687377 | 117.777 | 1101.356 |

Cada registro ocupa 1013 bytes sin firmar y 1220 bytes firmados. Total de comisiones: 1.704.892 lovelace; memoria agregada 2.292.452 y CPU agregada 872.000.462 (cuatro transacciones, no una). Tiempo de ejecución entre timestamps: 5,544 s. Se recalcularon hashes Blake2b-256 de los cuerpos, SHA-256 de CBOR firmados, ocho firmas Ed25519 y hashes de claves contra firmantes requeridos A y financiador, cuatro vectores de identidad, datums sucesores, mint, inputs/referencias/colateral, presupuestos individuales de redeemers frente al indexador y comisión exacta. Referencia Plutus V3 verificada por hash; no script inline. Los 26 UTxOs finales suman 304 ADA y su fingerprint recalculado coincide.

Comisiones = 155381 + 44 × 1220 + 168375 + ceil(mem × 0.0577 + cpu × 0.0000721). El gasto del redeemer mint es constante (425167 mem, 156647628 CPU); la diferencia E/G frente F/H está en spend (posición de entrada 1 frente a 0, +4194 mem, +2625477 CPU). Asociación observada, no prueba aislada de causalidad.

## Identidades

- E: `a59dc69fa4efe3f95d2702d9c0af091d4e2dacf23c5e2cc88778d68af2776ae2`; UTxO `bff27b51683d6fe5a81a5b7bb6ce75f6431ac4c12d33e377e6d21e8eaaf6493c#1`.
- F: `3b2b89620e5f5a965fd89c7a3125dae1cc8eab59ab210e5ba4f99567f2af5d4d`; UTxO `360faeaa1c09117f266edc3eaf2c140bb372bcfa022cb08ab7fa302f12a8b16d#1`.
- G: `52e70d3575e0e9c3664e007e5d39efdbb6bd3b91beb1cdccaaadce9b3825ad97`; UTxO `5ebaf572cef81ba1da7a391288995968513afb5a6bf2ce37bd3c12e8e78629b3#1`.
- H: `a37c35ac206f3659a4e55e9c6001141cb3c7aab724657a85b0d378ba8e36bb3d`; UTxO `f3fd8c5da53b678c14f3d35488ae4345b43e5860b946f7859604510e379d1e97#1`.

Raíz final: `f3fd8c5da53b678c14f3d35488ae4345b43e5860b946f7859604510e379d1e97#0`. Fingerprint final del proyecto: `b9dd35ec68781313b572727b698274978e93668a43c10393c10c1ef074b34d42`.

## Contabilidad (ADA)

| Concepto | Antes | Después |
|---|---:|---:|
| Aportado | 50 | 210 |
| Desembolsado | 36 | 36 |
| Reintegrado | 0 | 0 |
| Disponible | 14 | 174 |
| Depósitos técnicos | 110 | 130 |
| Custodia | 124 | 304 |
| Estados vivos | 22 | 26 |

Cada financiador aportó 40 ADA, bloqueó 5 ADA de depósito y pagó su comisión. A, B, C, D y T no cambiaron según fingerprints registrados. Comisión acumulada protocolo 14,053685 ADA, publicación 0,662393 ADA, total 14,716078 ADA (excluye faucet). Depósito de referencia separado 49,383980 ADA.

## Auditoría técnica y límites

- Arquitectura/concurrencia: cuatro consumos sucesivos de la raíz. No mide conflictos simultáneos ni reintentos. Referencia compartida de lectura.
- Fan-out: 153 lecturas de alto nivel (130 consultas de UTxOs, 3 lecturas de configuración y 20 de transacciones); instrumentación deliberada de auditoría, no mínimo operacional ni total HTTP.
- SQL: sin EXPLAIN, índices o filas examinadas; sin inferencias de costo de BD.
- Latencia: cuatro muestras, sin p95/p99 representativos; primera construcción más lenta, calentamiento no aislado.
- Seguridad: CBOR y firmas verificados en evidencia local, no consulta independiente al nodo ni certificación. El indexador presenta required_signers null; el CBOR contiene ambas claves. Parámetros reportados 11.0 frente a bloques 12.0, sin cambios.
- Complejidad: costos similares entre registros; no extrapolar a liquidaciones de múltiples participantes.

Siguiente etapa: P2, diez necesidades nuevas, usando T como pagador y A como autoridad. No modificar contratos ni parámetros.
