# GF-PREPROD-P9-B-10-A — Auditoría independiente

Fecha: 2026-12-11. Red preprod, magic 1. Modo reference_only.

**Resultado: aprobado para registro 10-B exclusivamente.** No se firmó ni envió durante la evaluación.

## Evidencia y trazabilidad

- Archivo: `preprod-saturation-need-10-evaluation-2026-12-11T20-38-25-433Z.json`.
- SHA-256: `0b955a3ae8e720712e1b1a68839f6a37bedcbb27f5fc6928b64360f83feb4fb2`.
- Hash transaccional: `a83499336a3aaef1aeb99a6ded96dcb80bfb4cab2585d704ae3bb2e780115f42`.
- Antecedente 09-B: `c7aa5ba096173bdc4ab3faa502d4d41260145777f343ede4d93e9535691f8004`.
- Cinco hashes de antecedentes cotejados con archivos (P2-A, P3, fondeo P9-A1-B, G-B y 09-B); blueprint SHA-256 y modelo de costos recalculados.
- Python: 9 serializaciones, 3 identidades, cuerpo, datums, redeemers, presupuestos, entradas, salidas y conservación verificados. JavaScript: `auditCandidate` satisfactorio. 46/46 pruebas unitarias locales (Node 22.16.0, sustituto local de Blake2b mediante Python).
- 9 conjuntos, 56 UTxOs únicos; before=after=09-B.after. Hashes de datums presentes verificados; cuatro salidas de 09-B coinciden con su bloque indexado. Recorrido completo del registro ordenado: 13 nodos incluido centinela, 12 necesidades; 7 compromisos. Invariantes financieras verificadas.

## Transición

EQUIPMENT-028, 10 ADA aprobados, cero pagados, depósito 5 ADA. Inserción sentinel: REGISTRY → 028 → 003; conserva sucesor. Consume P8-B#0 y 09-B#3; referencias G-B#0 y P3#0; colateral P1#2 preservado en caso válido. Único firmante requerido A. Dos NFTs nuevos.

- Obligación: `182ccfe9525a1266b2c658db8f6818164925e28341053c7db3b5ecdb08868f6a`.
- Nodo: `2f38fb344a465ae181f88870ec4124368723b1f4024439316c488954ce3b0185`.
- Necesidad: `652f1f8f099a718651ae63d53d36aff9827d99b5544d28f13819ee476f7b62c5`.

## Recursos y costos

| Concepto | Valor |
|---|---:|
| SPEND:0 memoria / CPU | 168221 / 69604304 |
| MINT:0 memoria / CPU | 844904 / 328167424 |
| Total memoria / CPU | 1013125 / 397771728 |
| Tamaño sin firma / firmado estimado | 1390 / 1496 bytes |
| Fee base / ejecución / referencia | 221205 / 87137 / 168375 lovelaces |
| Fee total | 476717 lovelaces |
| Colateral total / retorno condicional | 715076 / 9284924 lovelaces |
| Construcción | 2254.953 ms |
| Evaluaciones | 392.196 / 53.904 ms |
| Total | 8.436 s |
| Lecturas instrumentadas | 20 (18 direcciones, 1 genesis, 1 epoch) |

P8-A y 10-A tienen idénticos presupuestos por redeemer, tamaños y comisión, y parámetros de protocolo idénticos. Estados previos 11→36 (+227.27%). No es una demostración asintótica ni un experimento que aísle todas las variables: cambia el importe aprobado (6→10 ADA) y el contexto concreto. Diez evaluaciones P9-B con parámetros y blueprint iguales; memoria 1013125–1033328 y CPU 397771728–426875898. Siete intervalos interiores, dos cola y uno centinela. Fan-out instrumentado constante dentro de P9-B, no demuestra volumen constante de datos ni costo interno SDK constante.

## Conciliación prevista (no observada)

| Concepto | Antes | Después |
|---|---:|---:|
| Estados | 36 | 38 |
| Necesidades registradas | 12 | 13 |
| Necesidades pendientes | 10 | 11 |
| Demanda pendiente ADA | 96 | 106 |
| Capital comprometido ADA | 240 | 240 |
| Disponible ADA | 216 | 216 |
| Pagado ADA | 24 | 24 |
| Reembolsado ADA | 0 | 0 |
| Depósitos ADA | 180 | 190 |
| Custodia ADA | 396 | 406 |
| Fondeo operativo ADA | 155.660216 | 145.183499 |
| Comisiones acumuladas ADA | 12.058538 | 12.535255 |

Conservación de la transacción: 155660216+5000000=15000000+145183499+476717. No se mueve principal ni se realiza pago. Colateral condicional no es salida viva en caso válido.

## Alcance y pendientes

Sin cambios de código. No se consultó independientemente el ledger ni se reevaluó Plutus ni se recalculó script-data hash. Se compararon las respuestas de evaluación registradas, no se ejecutó un intérprete independiente. H-08-B-01 sigue pendiente en el conciliador; comprobar cuatro hashes de inclusión en 10-B. No se midieron concurrencia, p95/p99, volumen REST ni fan-out SDK interno; costo SQL no aplica. P9-C queda condicionado a auditoría de 10-B. Mantener una sola sumisión y observar ante ambigüedad.
