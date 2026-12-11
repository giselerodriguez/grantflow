# GF-PREPROD-P9-A2-G-B — Registro efectivo de G

Fecha: 2026-12-11. Red: preprod, magic 1. Resultado: auditoría offline satisfactoria.

- Evidencia: `preprod-saturation-commitment-g-submit-2026-12-11T18-49-13-210Z.json`
- SHA-256: `21fd64aef9f4c026c72254a7dcb5526b9c8279af8d032e2147f6064e25a6e6d7`
- Candidato G-A SHA-256: `b280976fa24800ee16ad662d39c516baea303d4e8c5f7d845566b0d7b1f9bc50`
- Tx: `48a712ded87499d0b844ea2f5de48870b0bac4d59736d20ad683817f857d085e`, bloque 5517566, slot 141331778, índice 0.
- Política: `98ea65bfb96b22cad769975767cbe2426d93da243577322c3bec34bc`.
- Compromiso: `e3a3f8c5f49f2f45a3feeda07d6b4bc3cdcea582b97296d1046a3a860d710c62`.
- Cuerpo firmado idéntico byte a byte al candidato, dos firmas Ed25519 verificadas independientemente, redeemers iguales, nueve serializaciones del candidato y cinco hashes de antecedentes verificados. Catorce controles informados verdaderos; conciliación independiente de nueve conjuntos y 18 estados. Reference script y colateral intactos. G entrega 40 ADA de capital, 5 de depósito y 0,426007 de comisión; cambio 54,573993 ADA. Contador raíz 6 → 7.
- Tamaño firmado 1220 bytes, indexador 1219 (discrepancia pendiente). Memoria 571016, CPU 216687377. Comisión 426007 lovelaces. Candidato sin firma 1013 bytes.
- Salidas 0 raíz 5 ADA, 1 compromiso 45 ADA, 2 cambio 54,573993 ADA. Salida colateral 3 hipotética no activa.
- Firmas A/G: 15,747/7,333 ms, unión 2,944 ms, envío 395,197 ms. Aceptación a indexación observada 28,813 s; a conciliación 39,639 s; total 46,473 s. 48 lecturas REST instrumentadas, 7 sondeos.

## Conciliación

Capital comprometido 240 ADA = 24 desembolsado + 0 reintegrado + 216 disponible. Custodia 306 ADA (216 capital + 90 depósitos). Externos A 9254,837288, B 84,573993, C–G 322,869965; pagos 24; comisiones acumuladas 7,718754. Total 10000 ADA, diferencia cero lovelaces. B–G: costos computacionales idénticos observados, no prueba formal de O(1).

Limitaciones: no consulta nueva al ledger, no reevaluación Plutus ni recálculo independiente del script-data hash; no prueba de finalidad irreversible. No se repitieron las pruebas de código sin cambios. Pendientes p95/p99, concurrencia y tráfico interno del SDK; SQL no aplica a esta fase.
