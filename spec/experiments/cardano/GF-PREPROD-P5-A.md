# GF-PREPROD-P5-A — Evaluación de la primera necesidad

Fecha: 2026-12-11. Red: preprod, magic 1. Estado: candidato construido y auditado, sin firma ni envío. No es una constatación independiente del ledger.

## Evidencia

- Archivo: `runs/preprod-need-evaluation-2026-12-11T15-28-08-038Z.json`.
- SHA-256: `8c05e77578b30997d1e8f5e41085382d28484ab1b975569f2731d0f792dd71e8`.
- Candidato: `d735e220f7950cda3966b04f7ca3af1a5745d944efae65bd3456300bfeebb03a`.
- CBOR unsigned SHA-256: `c2ae5e0d3374edd32e0993672267d34520d6b48e99e05e1151b0eba0cfc82054`.
- Policy: `98ea65bfb96b22cad769975767cbe2426d93da243577322c3bec34bc`.
- Obligation: `ab21c18b938771128466c77ebf1630615eafb559bc6104c37a26d268a01bef9b`.
- Registry node: `14f578acd9f762dff9e4ae7a4e32033914379b1a68b41e3bc44c72ecf9d07c90`.
- Need: `c6287ca61a9244352074bd1341ae1fb05f0306d9d8a8841b91bc463a1bc48df5`.
- Receptor: `a29cdcae91d1872c3f5835a04aed1627b57cf070154986e6a28a081f`.

## Auditoría

Python: 9/9 serializaciones deserializadas y SHA-256 recalculados; hash Blake2b-256 del cuerpo y tres vectores de identidad reconstruidos. Coinciden los hashes P2-A/P2-B/P3/P4-A/P4-B y los snapshots P4-B/P5-A. Antes y después idénticos. Entradas normales: financiación P4-B#2 y REGISTRY P2-B#1. Referencias: PROJECT P4-B#0 y script P3#0. Colateral P1#2. Un firmante requerido (opener); sin script inline. Mint de dos NFT exactos; datums y redeemers verificados. Centinela None→obligation, nuevo nodo obligation→None. Aprobación 12 ADA, desembolso cero, depósito 5 ADA por estado. La billetera receptora independiente fue preparada localmente; no se requiere su firma. Evidencia económica sintética.

## Métricas

| Concepto | Valor |
|---|---:|
| Unsigned | 1355 B |
| Firmado previsto | 1461 B |
| SPEND:1 memoria / CPU | 172021 / 71906976 |
| MINT:0 memoria / CPU | 841542 / 326332683 |
| Total memoria / CPU | 1013563 / 398239659 |
| Comisión base | 219665 lovelaces |
| Ejecución | 87196 lovelaces |
| Referencia | 168375 lovelaces |
| Comisión total | 475236 lovelaces |
| Construcción | 2334.763 ms |
| Evaluaciones | 473.520 / 26.246 ms |
| Duración total | 4813 ms |
| Lecturas REST instrumentadas | 6 (4 direcciones, 1 génesis, 1 parámetros) |

Dos evaluaciones con presupuestos idénticos. Conservación prevista: 58.846335 + 5 = 15 + 48.371099 + 0.475236 ADA. Colateral total 0.712854 ADA y retorno contingente 9.287146 ADA; no se consume si la ejecución es válida. P5-B previsto: 6 estados, 50 ADA de custodia (20 financieros, 30 técnicos), 12 aprobados, 0 desembolsados. No hay mediciones de concurrencia, SQL, p95/p99 ni conteo completo de llamadas internas del SDK. Comparación histórica GF-CARDANO-005: 12652 B y 797982 lovelaces, no control causal entre instancias.
