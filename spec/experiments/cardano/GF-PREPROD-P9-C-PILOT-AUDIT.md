# GF-PREPROD-P9-C-PILOT — Auditoría independiente

**Resultado:** satisfactorio para el candidato no firmado y las evaluaciones archivadas. No se certifica inclusión en ledger.

- Evidencia: `preprod-saturation-pilot-2026-12-11T21-05-19-616Z.json`.
- SHA-256: `b992d47e8907d9e22727112f2cd4d9e25324e4d70a2f41800828a8b483cacac6`.
- Plan: `6fc8e2d755f0f678b5c1a7abae89e2ab1c6bdaf4b7183f0f2e2a390f5b9c87d5`.
- Base 10-B: `ec9007b6b8988612f7ee1b647a17897dbe1c5cade09ce4ba7e2ace596c61ed75`.
- Hash de cuerpo: `913a75cfbc658beb1a68c6a1150439585f57c1bacaa1ac5e6e5411e78d1046ad`.
- SHA-256 CBOR: `88d71ddb16fcce7e6d7901fe4b060ce0d18e600f3b2cd5412bc3b81ae07db9c5`.
- Hash de contenido económico: `02ddd1bbd996a1faa0a53b0d088c2c515d8535f27f064d7203508aabd353d6d0`.
- Pruebas del repositorio según terminal: 194/194, 672,60739 ms.

## Verificaciones

Python: decodificación independiente del CBOR, hash de cuerpo, nueve serializaciones, hashes de antecedentes y blueprint, parámetros de 10-A, hash del modelo de costos, identidades de orden/recibo/contenido, entradas normales/referencia/colateral, dos firmantes, cinco salidas económicas y cambio, datums, mint y redeemers, conservación de valor, comisión, colateral, dos evaluaciones coincidentes y 58 UTxOs en nueve conjuntos. Snapshot anterior y posterior idéntico a 10-B, incluidos bloques; 38 estados. JavaScript: definición regenerada a partir de plan y base, auditor del módulo de liquidación sobre CBOR real, resultado idéntico a `cborAudit`; auditor extendido verifica también contexto económico inicial y totales del constructor.

## Resultados

| Métrica | Valor |
|---|---:|
| Memoria | 2.400.059 |
| CPU | 997.306.466 |
| Bytes sin firma / estimados firmados | 2.216 / 2.423 |
| Comisión base / ejecución / referencia (lovelace) | 261.993 / 210.390 / 168.375 |
| Comisión total (lovelace) | 640.758 |
| Colateral total / retorno (lovelace) | 961.137 / 9.038.863 |
| Cambio (lovelace) | 139.542.741 |
| Construcción (ms) | 2.424,500 |
| Evaluaciones (ms) | 495,805 / 51,263 |
| Tiempo total (s) | 8,511 |
| Lecturas REST instrumentadas | 20 |

Conservación hipotética: 55.000.000 + 145.183.499 = 43.000.000 + 5.000.000 + 5.000.000 + 5.000.000 + 2.000.000 + 139.542.741 + 640.758. Capital de C: 40 = 2 + 0 + 38 ADA; necesidad 004: 10 aprobados, 2 pagados, 8 pendientes. No se aplicaron estas transiciones. Anchor: 82,1544 % memoria y 84,1146 % CPU.

## Límites de la auditoría

No se consultó independientemente el ledger, no se reejecutó Plutus, no se recalculó el script-data hash ni se comprobó un tamaño firmado real. JavaScript local con sustituto Blake2b basado en Python; no Mesh instalado localmente. Los resultados son presupuestos archivados del evaluador, no una prueba de aceptación de una transacción firmada. No hay evidencia p95/p99 ni pruebas de concurrencia; no aplica SQL. H-08-B-01 sigue pendiente en el conciliador histórico.
