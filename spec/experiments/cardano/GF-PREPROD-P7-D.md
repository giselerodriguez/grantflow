# GF-PREPROD-P7-D — Evaluación multifinanciador

**Resultado:** candidato auditado satisfactoriamente; sin firma ni envío. Red preprod, magic 1, epoch 330. Settlement Protocol (SP), asignación experimental manual; no constituye una ejecución del Allocation Engine ni del Governance Model integral.

## Evidencia

- `preprod-multi-settlement-evaluation-2026-12-11T16-49-30-503Z.json`
- SHA-256: `3289d2b8a90e4cdbff9f79756e83bacd93f660c9e28b7910f7de7f0b31b44e6e`
- Hash del cuerpo: `6770c31c8ac85eb603d7389d4c7b621606322c7af961f1bb20a3180680809eb9`
- SHA-256 CBOR sin firmar: `3f1126fe7c81ed2edb675f20c8d0ffa3e1460b38d362fa3dd0a97a10f22e6051`
- Policy: `98ea65bfb96b22cad769975767cbe2426d93da243577322c3bec34bc`
- ORDER-002: `3bab563e0ec25052231de67c27bd8f4c6826cbdc0bd5e7d188191829d9c4c9dc`
- Recibo: `0230389eab75d8d4953b2f52b6d637478616282cccd5b8f0efb8e8c29144efc1`
- Contenido: `fe02e1fe133e1a6749fb6bdeb5632877967020d30ed38bf7cf939f2d2e708402`

## Auditoría independiente

Python: 9 serializaciones deserializadas y sus SHA-256 recalculados; 8 hashes de evidencias previas; igualdad de los cuatro conjuntos de estados antes/después y continuidad exacta con P7-C-B. Tres vectores reconstruidos desde los datums previos y sus hashes Blake2b-256. Entradas normales, referencias, colateral, dos autoridades, mint, seis datums de salida y cinco redeemers verificados contra los estados previos. Dos evaluaciones idénticas al CBOR final. Sin testigos de clave ni script inline. No se consultó independientemente al ledger.

| Redeemer | Memoria | CPU |
|---|---:|---:|
| SPEND:0 (NEED) | 175693 | 66686976 |
| SPEND:2 (anchor A) | 2745491 | 1145547588 |
| SPEND:3 (ORDERS) | 188275 | 74563407 |
| SPEND:4 (B) | 192469 | 77188884 |
| MINT:0 | 154368 | 56691434 |
| Total | 3456296 | 1420678289 |

CBOR sin firmar: 2608 B. Firmado previsto: 2815 B. Fee 749476 lovelace = 279241 base + 301860 ejecución + 168375 referencia. Colateral total previsto 1124214, retorno condicional 8875786. Memoria 19,75%, CPU 14,21%, tamaño 17,18% de límites. Anchor 79,43% memoria y 80,63% CPU.

## Conservación

Entradas consumibles 48 000 000 + 32 268 005 = 80 268 005 lovelace. Salidas previstas: A 9 000 000; B 17 000 000; NEED 5 000 000; ORDERS 5 000 000; RECEIPT 5 000 000; pago 12 000 000; cambio 26 518 529. Salidas + fee = 80 268 005. PROJECT y referencia no consumidos; colateral condicional no forma parte de las salidas normales. Orden nueva anterior al recibo histórico; sucesor preservado. Después de ejecución válida: A C20 D16 R0 S4, B C20 D8 R0 S12 (ADA), ambas necesidades satisfechas, custodia 71 ADA = 16 financieros + 55 técnicos. 11 estados previstos. No efectivos todavía.

## Rendimiento y límites

Construcción 2290,152 ms; evaluaciones 357,280 y 34,140 ms; duración total 5784 ms. 10 lecturas REST instrumentadas (8 addresses, 1 genesis, 1 epochs), no incluye toda llamada interna SDK. Fan-out y reconciliación dependen del tamaño de conjuntos; los comparadores actuales usan búsquedas lineales repetidas, refactor pendiente. SQL no aplica directamente. No hay p95/p99 ni prueba de concurrencia. Contención potencial sobre ambos compromisos, necesidad, predecesor ORDERS y UTxO operativo. 8 pruebas unitarias pasaron en entorno de usuario, no constituyen pruebas negativas Plutus. No demuestra optimalidad de asignación ni finalidad. P7-E pendiente.
