# GF-PREPROD-P8-B — Registro efectivo de la necesidad de control

Fecha: 2026-12-11. Red Cardano preprod, magic 1. Estado: observado y auditado sobre evidencia aportada.

## Evidencia y trazabilidad

- Archivo: `preprod-security-need-submit-2026-12-11T17-11-44-180Z.json`.
- SHA-256: `38137ffe1f37565c7b7bb9de0642e44e60a3ac0d61cce2082fe7959b26164a8b`.
- P8-A: `b831fac18cd728d1f113a70da6ba5c7343443fa7de51bfedc846bde6b20aa511`.
- Transacción: `53b09d011ac601d0bdc85b0cae3ad5fa7fbe2c39f04511afd4a443dbe93dc6ce`.
- Bloque 5517329, slot 141325932, índice 8; hash `e6e981e519d17fc1f4cc8f9889d634c68f9a3d6d630218cb31ae08bb27b26ee9`.
- CBOR sin firma SHA-256 `5b318d4470e382d7b8c54c63c127df7d6d7e741592a379ef95fdafc3f99bcf7a`; firmado `18bd733ef828cfa90a690aebebc54a4f6578dd5410d158b3c25a1751c9280488`.

## Auditoría independiente

Python: nueve serializaciones P8-A, tres identidades, cuerpo firmado idéntico, hash del cuerpo, firma Ed25519 contra dicho hash, Blake2b-224 de clave pública, dos redeemers preservados, continuidad exacta del snapshot, diferencia de conjuntos de UTxOs, cuatro salidas normales, datums y hashes, colateral original vivo, retorno condicional ausente de UTxOs activos, conservación exacta. Los nueve controles declarados son verdaderos. Terminal: 29/29 pruebas unitarias y de regresión (128,563395 ms).

| Salida | ADA | Rol |
|---|---:|---|
| 0 | 5 | Centinela actualizado |
| 1 | 5 | Nodo 003, sucesor 002 |
| 2 | 5 | Necesidad 003: aprobado 6, pagado 0 |
| 3 | 16,041812 | Cambio A |

Colateral total condicional 0,715076 ADA; retorno condicional 9,284924 ADA no activo. Comisión 0,476717 ADA. Memoria 1.013.125, CPU 397.771.728. Tamaño local firmado 1.496 B; indexador 1.495 B, causa no demostrada.

## Conciliación global

| Concepto | ADA |
|---|---:|
| Capital disponible A | 4 |
| Capital disponible B | 12 |
| Depósitos técnicos | 65 |
| Pagos anteriores | 24 |
| Fondos externos A | 9805,034205 |
| Fondos externos B | 84,573993 |
| Comisiones acumuladas | 5,391802 |
| Total | 10000 |

13 estados activos; 81 ADA bajo custodia contractual. Capital comprometido 40 = 24 desembolsado + 16 disponible + 0 reembolsado.

## Rendimiento y límites

Firma 29,067 ms, envío 399,050 ms; aceptación a primera observación 34,723 s, aceptación a conciliación 42,505 s aproximadamente; duración 46,794 s. 29 lecturas instrumentadas: genesis 1, epochs 1, addresses 16, txs 11. Ocho ciclos. No se midieron todas las llamadas internas del SDK, p95/p99 ni concurrencia real. El registro consume centinela y fondos operativos, PROJECT y script son referencias. Comparación indexada off-chain con Map (esperada lineal en número de UTxOs para tamaño de activos acotado); no se midió su escalabilidad. No hay SQL en este experimento. Se mantienen pendientes recuperación de depósitos, refactorización REST y pruebas negativas contractuales.

El informe verifica evidencia suministrada, no una consulta independiente al ledger, ni finalidad irreversible. No se modificó el contrato Aiken.
