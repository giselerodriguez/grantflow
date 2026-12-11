# GF-PREPROD-P4-A — Evaluación del primer compromiso

Fecha: 2026-12-11. Red Cardano preprod, magic 1. Estado: candidato auditado, sin firma ni envío.

## Evidencias

- `preprod-commitment-evaluation-2026-12-11T14-52-41-237Z.json`, SHA-256 `ca38b8426a0327fad533ea32acfd6c1a21e5ee60e6ac8a26f8613c46c3d35d8a`.
- CBOR sin firmar SHA-256 `2547d228c7694481a6d9679e3bfdca63ea2640f8833babf801c44ea56a5f3efe`.
- Hash del cuerpo `072d1b4b37b372367b499499162ce04fdd4ddc7faeaeb759475b65ab32a4d0f6`.
- Policy `98ea65bfb96b22cad769975767cbe2426d93da243577322c3bec34bc`.
- Commitment ID `25f223aa53cefb9aa9270ed3fc3d36cb8165a1ea306f45910355fba63b07bac7`.

Auditoría Python independiente: 9 serializaciones con tamaño, SHA y decodificación válidos; hash del cuerpo Blake2b-256; continuidad SHA de P2-A/P2-B/P3; snapshots P3 y P4-A coincidentes; vector de identidad recalculado; referencias de entrada, colateral y script; único NFT mint; dos datums y dos redeemers exactos; testigo de redeemers exclusivamente, sin firma ni script inline; dos evaluaciones coincidentes; comisión y conservación recalculadas.

## Recursos y economía

| Métrica | Resultado |
|---|---:|
| CBOR sin firmar | 983 B |
| CBOR firmado previsto | 1089 B |
| SPEND:0 memoria / CPU | 145849 / 60039749 |
| MINT:0 memoria / CPU | 422037 / 155744575 |
| Total memoria / CPU | 567886 / 215784324 |
| Base (lovelaces) | 203297 |
| Ejecución | 48326 |
| Referencia (11225 × 15) | 168375 |
| Comisión prevista | 419998 |
| Colateral total contingente | 629997 |
| Retorno contingente | 9370003 |

Entradas normales 89.266333 ADA (raíz 5 + financiación 84.266333); salidas 5 + 25 + 58.846335 ADA; diferencia 0.419998 ADA. Raíz contador 0→1; capital 20=0+0+20 ADA; depósito compromiso 5. Custodia prevista 40 ADA, 20 principal y 20 depósitos. REGISTRY y ORDERS se preservan. Reference script y colateral no son entradas normales. Estado real aún 15 ADA; ningún cambio observado durante P4-A.

## Rendimiento y límites

Construcción 3166.095 ms; evaluaciones 311.277 y 18.394 ms; 6 lecturas de alto nivel instrumentadas y 2 evaluaciones, no total HTTP interno del SDK. Duración del experimento 5.609 s. No se midieron p95/p99, SQL ni concurrencia; el registro consume la raíz compartida, posible punto de contención. Comparación histórica 004: 12276 B y 743851 lovelaces vs 1089 B y 419998 previstos; no es un A/B controlado entre redes. No se ha comprobado aceptación del ledger del candidato P4-A.
