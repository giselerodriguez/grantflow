# GF-PREPROD-P7-B-A — Evaluación del segundo compromiso

Fecha: 2026-12-11. Red preprod, magic 1. Época 330.

## Resultado

Evaluación satisfactoria, no firmada ni enviada. 5/5 pruebas unitarias reportadas por la operadora (95,680397 ms); 9/9 serializaciones comprobadas en Python; dos respuestas del evaluador idénticas a los presupuestos del candidato. El auditor JS reutilizado también aceptó el candidato persistido, previa restauración explícita de los enteros monetarios.

- Evidencia: `runs/preprod-cofunding-evaluation-2026-12-11T16-13-40-095Z.json`.
- SHA-256: `d81da7e6e038ec02cfc79587abeb85ca9bbf6794ed9e3b4bf8fe1b05e6867a90`.
- CBOR sin firmar SHA-256: `8981937973cd103497b8f2f7919b9bd75adc701a6e4600fbf9be950047c3f156`.
- Hash del cuerpo Blake2b-256: `ddf3298c02c5157e2d124697ecc6a1bf1acb9f318a0b767c4e12b80a76cbc09c`.
- Policy: `98ea65bfb96b22cad769975767cbe2426d93da243577322c3bec34bc`.
- Compromiso B: `db9bdce8616f9f9beae952c31498cdee49f86801595eb88957c45e094817564e`.
- Autoridades: opener `e5c6468a15ced3a10068e624f1c6f7c15fd1021e119dc8fde3207aa5`, B `87d73b5064590f59633d642a86b7863b14207e8c6469337aac452b29`.

## Entradas y salidas previstas

Consumir PROJECT P4-B#0 (5 ADA) y operativo P7-A#0 (100 ADA). Referencia P3#0, colateral P7-A#1 (10 ADA); ninguna firma real incorporada. Salidas PROJECT#0 (5 ADA, contador 2), COMMITMENT#1 (25 ADA, 20 principal y 5 depósito), cambio B#2 (74,573993 ADA). Mint de un NFT; sin script inline. Colateral total 639011 lovelaces y retorno condicional 9360989, no aplicable si válida.

Conservación: 105000000 = 5000000 + 25000000 + 74573993 + 426007 lovelaces.

## Presupuestos y costo

| Redeemer | Memoria | CPU |
|---|---:|---:|
| SPEND:0 | 145849 | 60039749 |
| MINT:0 | 425167 | 156647628 |
| Total | 571016 | 216687377 |

1013 bytes sin firmar, 1220 bytes firmados previstos. Comisión prevista 426007 = 209061 base + 48571 ejecución + 168375 referencia. Límites 16384 bytes, 17500000 memoria, 10000000000 CPU. Construcción 2138,396 ms; evaluaciones 335,777 y 24,729 ms; duración 5,730 s. Diez lecturas instrumentadas (8 direcciones + genesis + parámetros), excluyendo tráfico interno SDK no instrumentado.

## Alcance y limitaciones

Snapshots antes/después idénticos, continuidad con P7-A y evidencias P2/P3 verificada. No demuestra firma ni aceptación ledger. La evaluación no sustituye pruebas de ausencia de autorización en P8. Contención potencial en PROJECT y operativo B; sin mediciones p95/p99 ni pruebas concurrentes. SQL no aplica. Las pruebas de modularización permiten aislar auditor, pero sigue pendiente consolidar REST, CBOR y conciliación sin alterar archivos históricos. El auditor local de JS se ejecutó con sustituto Python de Noble, no con dependencias reales (la operadora sí ejecutó las cinco pruebas con su entorno).
