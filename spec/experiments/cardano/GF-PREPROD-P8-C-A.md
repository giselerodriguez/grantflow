# GF-PREPROD-P8-C-A — Autorización multifinanciador

Fecha: 2026-12-11. Red preprod, magic 1. Evaluación exclusivamente, sin firma ni envío.

## Evidencia y verificación

- Evidencia: `preprod-security-authorization-2026-12-11T17-19-26-070Z.json`.
- SHA-256: `ed47fa8c0454efde8fee856414c2c6b4d2bc32489699f0e05b6cdec9e81beb09`.
- 19/19 pruebas unitarias informadas por la terminal (99,746 ms).
- Auditoría Python independiente: 30 serializaciones, hashes, tres vectores de identidad reconstruidos, entradas, salidas, datums, mint, redeemers, presupuestos, conservación y continuidad con P8-B. Ocho hashes de evidencias previas verificados.
- Control final idéntico al inicial: nueve hashes de serialización, CBOR final, presupuestos y comisión.
- Cuerpo control: `74b45fd72698f8d08aa2233474ef38ec7fc7d2a9d82061905a478e4341a2ddac`.
- SHA-256 CBOR sin firmar: `778f07c111e8be95a20ca142b177d1fc277baabc850ebba0913a0f11c8c96da0`.

## Matriz

| Caso | Resultado | Memoria | CPU | Tiempo primera evaluación ms |
|---|---|---:|---:|---:|
| Control | 5 redeemers válidos, total | 3480800 | 1445409128 | 393.541 |
| Sin A | SCRIPT_FAILURE Spend[2], presupuesto consumido en anchor | 2215110 | 954084493 | 35.330 |
| Sin B | SCRIPT_FAILURE Spend[2], presupuesto consumido en anchor | 2600504 | 1097751100 | 62.699 |
| Solo receptor | SCRIPT_FAILURE Spend[2], presupuesto consumido en anchor | 2215110 | 954084493 | 46.921 |
| Control final | 5 redeemers válidos, total | 3480800 | 1445409128 | 77.203 |

El control final repitió la evaluación con 30,738 ms; el inicial con 49,113 ms. No comparar presupuestos parciales de un fallo con totales de una evaluación exitosa como si fueran la misma magnitud.

## Atribución

Las tres variantes alcanzaron la evaluación Plutus, error `SCRIPT_FAILURE` de la misma política en el anchor. Los CBOR entregados al evaluador conservan entradas, referencias, los seis outputs económicos, mint y redeemers (incluidos presupuestos iniciales). Los firmantes declarados cambian conforme al diseño; también cambia la comisión provisional y, de manera compensada, cambio y retorno de colateral. Comisión inicial de evaluación: 2181094 lovelaces control, 2179774 sin A y solo receptor, 2175330 sin B. No se trata de una comparación byte a byte que varía exclusivamente el campo de firmantes. El código fuente de `settlement_participants.ak` exige `list.has(tx.extra_signatories, before.funder)` para cada débito; no se observan lecturas de fee o tx.id en la ruta contractual de liquidación revisada. La coincidencia diferencial es evidencia favorable a autorización; no hay traza que identifique la expresión exacta ni reproducción del binario desde fuente en esta auditoría. No se probaron testigos reales ausentes en fase 1 del ledger. Evaluación SDK con snapshot preprod, no rechazo de una transacción enviada al ledger.

## Control económico

A: 2 ADA; B: 4 ADA; NEED003: 6 ADA. Capital posterior hipotético: A2, B8. Comisión prevista 755401 = 281969 base + 305057 ejecución + 168375 referencia. 2670 bytes sin firma, 2877 estimados firmados. Control no ejecutado. Anchor Spend[2]: 2769995 memoria y 1170278427 CPU. Los cuatro conjuntos de UTxOs observados antes/después son iguales a P8-B; los hashes de snapshots registrados por caso coinciden. 13 estados, custodia 81 ADA (16 financieros + 65 técnicos), pagos previos 24 ADA, comisiones acumuladas 5,391802 ADA; total 10000 ADA.

## Rendimiento y límites

15,442 s de duración total; 30 lecturas REST instrumentadas (28 addresses, 1 genesis, 1 epochs). Siete llamadas al evaluador, cuatro satisfactorias y tres fallos. No se midió fan-out interno SDK completo, p95/p99, contención concurrente ni SQL. Estado preservado en observaciones, no prueba de finalidad irreversible. El próximo experimento debe distinguir fallos del constructor, de infraestructura y de Plutus, y preservar los controles positivos.
