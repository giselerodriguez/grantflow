# GF-PREPROD-P8-A — Auditoría independiente

**Estado:** candidato evaluado y auditado, sin firma ni envío. No constituye todavía una prueba negativa de liquidación.

- Evidencia: `preprod-security-need-evaluation-2026-12-11T17-06-01-227Z.json`.
- SHA-256: `b831fac18cd728d1f113a70da6ba5c7343443fa7de51bfedc846bde6b20aa511`.
- Candidato: `53b09d011ac601d0bdc85b0cae3ad5fa7fbe2c39f04511afd4a443dbe93dc6ce`.
- CBOR sin firma SHA-256: `5b318d4470e382d7b8c54c63c127df7d6d7e741592a379ef95fdafc3f99bcf7a`.
- Policy: `98ea65bfb96b22cad769975767cbe2426d93da243577322c3bec34bc`.

## Resultados

18/18 pruebas unitarias informadas por la usuaria. Auditoría Python: nueve serializaciones decodificadas y hashes verificados; tres identidades recalculadas por Blake2b-256 sobre CBOR independiente; continuidad exacta con snapshots P7-E y hashes de P1, P2-A, P3, P5-A, P7-D, P7-E. Dos respuestas del evaluador iguales a presupuestos del CBOR final. Sin firma, envío ni mutación observada de cuatro conjuntos.

| Redeemer | Memoria | CPU |
|---|---:|---:|
| SPEND:0 | 168221 | 69604304 |
| MINT:0 | 844904 | 328167424 |
| Total | 1013125 | 397771728 |

Comisión 476717 lovelaces = 221205 base + 87137 ejecución + 168375 referencia. 1390 bytes sin firma; 1496 previstos firmados. Colateral total condicional 715076 lovelaces; retorno 9284924. Construcción 2227.539 ms; evaluaciones 440.693 y 24.386 ms; duración total 5989 ms; 10 lecturas instrumentadas (8 direcciones, 1 genesis, 1 epochs).

## Transición prevista

Consume REGISTRY P7-C-B#0 y cambio P7-E#6 de 26518529 lovelaces. PROJECT y script son referencias. Colateral A P1#2. Emite nodo y necesidad, cada NFT en cantidad 1. Centinela → 003 (`18cffd6c5894709e355339bf06ad5f75a563afa50a45bc3a03b31e2f78b35045`) → 002 → 001. Tres salidas de 5 ADA y cambio 16041812 lovelaces. NEED 003 aprobado 6 ADA, pagado cero. Conservación: 31518529 = 15000000 + 16041812 + 476717. No afecta compromisos ni pagos históricos.

## Límites

Verificación de evidencia, no consulta independiente al ledger. Tres registros comparables no establecen complejidad global constante. Fan-out instrumentado no incluye todas las llamadas internas SDK. SQL no aplica, p95/p99 y concurrencia no caracterizados. P8-C requiere control positivo y variantes independientes sobre entradas vivas, distinguiendo fallo de construcción, evaluación de contrato y validación de testigos. Ningún candidato inválido se enviará.
