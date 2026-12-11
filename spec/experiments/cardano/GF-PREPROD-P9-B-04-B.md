# GF-PREPROD-P9-B-04-B — Registro efectivo de EQUIPMENT-007

Fecha: 2026-12-11. Preprod, magic 1, epoch 330. Resultado: auditoría offline satisfactoria de la evidencia indexada.

## Evidencia y continuidad

- Archivo: `preprod-saturation-need-04-submit-2026-12-11T19-37-21-957Z.json`.
- SHA-256: `e1fc944eb5f2bd656d394bc12640a582d5a6f7108d6c449856ca212656cd785b`.
- Candidato 04-A: `df72ba77b9d5dd02c0e87803ffe931f18b870b5eadec4a71710bfa03dce59c7c`.
- Antecedente 03-B: `d96a90be515bff73e0377bf8104d87d88696e84669038434ad4a487d45b857a7`.
- Tx: `d8f00f8b0b61f214252e4fa0b5cadded4c5d5910a87d423ee0e51ce8305e4cc9`.
- Bloque 5517693, hash `d627e466693fa48d88e4ac5e9089789b48cbe11dd00cb35b8085bc16202bdeab`, slot 141334674, índice 2.
- CBOR firmado SHA-256: `af1db290e6d5e0990ad16390652220e5d894ea36d171b5239b2a5c362b5790c3`.
- CBOR sin firma SHA-256: `b35dfcaf2a6425b515fe4c038a83eca640f43f6860b18dcb9dc06fbaf5763c06`.

## Controles

Python: se reejecutó el auditor 04-A (9 serializaciones, tres identidades, cinco hashes antecedentes, dos evaluaciones concordantes). Se verificó continuidad exacta 03-B → 04-A → 04-B, definición, cuerpo firmado idéntico byte a byte, hash transaccional, firma Ed25519 real y hash de clave A, redeemers y presupuestos, entradas normales y de referencia, colateral, salidas y datums indexados, conciliación de nueve conjuntos y 26 estados, preservación de UTxOs no consumidos, ausencia de duplicados por conjunto, ocho controles reportados positivos y conservación de valor. Node 22.16.0: auditCandidate, reconcile y verifyIndexed satisfactorios; sustituto local de Noble Blake2b basado en Python. Se ejecutó defineNeed para el paso 05. No se modificó código del repositorio.

## Transición

Registro: REG → 003 → 002 → 005 → 004 → 001 → 007 → 006. Se consumen 03-B#0 y #3. Salidas #0 predecesor 001, #1 nodo 007, #2 NEED 007 (5 ADA cada uno), #3 cambio 208.071337 ADA. Retorno condicional #4 9.276157 ADA no vivo; colateral original 10 ADA preservado. Referencias PROJECT G y script P3 preservadas.

Conservación transaccional (lovelaces): 223553899 = 15000000 + 208071337 + 482562.

26 estados: 346 ADA en custodia = 216 disponibles + 130 técnicos. Siete financiadores; siete necesidades, cinco pendientes (46 ADA), dos pagadas (24 ADA). 240 = 24 + 0 + 216. Fondos externos A 9212.908625 ADA, B–G 407.443958 ADA, pagos 24 ADA, comisiones acumuladas 9.647417 ADA; total 10000 ADA, diferencia cero lovelaces.

## Rendimiento

| Indicador | 01-B | 02-B | 03-B | 04-B |
|---|---:|---:|---:|---:|
| Memoria | 1031566 | 1032890 | 1033328 | 1032890 |
| CPU | 426015463 | 426407967 | 426875898 | 426407967 |
| Bytes firmados | 1556 | 1556 | 1521 | 1556 |
| Comisión (lovelaces) | 482458 | 482562 | 481081 | 482562 |
| Firma (ms) | 21.598 | 22.541 | 22.778 | 85.145 |
| Envío (ms) | 982.008 | 407.335 | 956.062 | 426.618 |
| Aceptación → primera observación (s) | 107.535 | 23.479 | 22.904 | 40.244 |
| Aceptación → conciliación (s) | 110.037 | 34.841 | 34.486 | 42.975 |
| Duración total (s) | 117.535 | 41.449 | 41.610 | 49.867 |
| Lecturas REST | 51 | 47 | 47 | 39 |
| Polls | 20 | 6 | 6 | 8 |

Lecturas 04-B: 27 direcciones, 10 tx, 1 genesis, 1 epoch. HTTP 200. Tamaño indexado 1555 vs firmado 1556; discrepancia de un byte persistente, sin divergencia en el cuerpo o valor verificados. Firma 85.145 ms (3.74× respecto a 03-B), observación 40.244 s. No atribuir causalidad a crecimiento del registro; latencias operativas y costo Plutus son métricas diferentes. Fan-out instrumentado no mide volumen ni tráfico interno del SDK. Contención por predecesor y cadena de fondeo compartida; p95/p99 y concurrencia pendientes. SQL no aplica.

## Siguiente paso 05-A

EQUIPMENT-008, aprobado 10 ADA, intervalo interior entre 007 y 006. Predecesor 04-B#1, fondeo 04-B#3 (208.071337 ADA). Identidad recalculada Python y JavaScript: `dd109b2d5be2f8773a55722a9038b779d0ad5e76744218d70501474960f916b3`. Registro previsto: REG → 003 → 002 → 005 → 004 → 001 → 007 → 008 → 006. Evaluar sin firmar ni enviar.

## Alcance

Auditoría offline de archivos, no consulta nueva al ledger, no nueva ejecución Plutus, no recálculo de script-data hash, no repetición de las 46 pruebas históricas. El primer intento de imprimir el resultado de defineNeed falló por JSON.stringify de BigInt en el comando auxiliar de auditoría; se corrigió la impresión mediante replacer y se ejecutaron nuevamente los controles con éxito. No afectó los módulos ni la transacción.
