# GF-CARDANO-005 — Registro de necesidad

## Resultado

Aceptado e indexado en el devnet local (magic 42), bloque 2216, slot 4007. Once comprobaciones informadas como verdaderas. JSON de terminal idéntico al adjunto.

- Evidencia: `project-need-2026-12-11T02-21-50-815Z.json`
- SHA-256: `42ccb30dd1cc6cc5e9319d62ddd78bcac34d048be8866343c7c09b3b842312bf`
- Transacción: `a197c99774f2110226affad98f4d6c40f6cf7309eea72bb086b0dca3a4302a5b`
- Blueprint: `81f7eedbeb58312aed7d36268a3a28e3ee6e75bf889716aca36549a5db23bcd4`
- Parámetros guardados: `bd543207ceaaba5a772e685354cea7feacd115a72d3656b3a113f90192cc15be`
- Política: `7475cde65a1a2baff104c2e2222c236794b2d1d762c7fc32951d9c42`

## Métricas

| Métrica | Valor |
|---|---:|
| Tamaño firmado | 12.652 B |
| Construcción | 490,812 ms |
| Firma | 19,486 ms |
| Envío | 15,949 ms |
| Inclusión observada desde envío | 1.024,215 ms |
| CPU declarada | 393.493.746 |
| Memoria declarada | 997.248 |
| Comisión | 797.982 lovelace |
| Colateral declarado | 1.196.973 lovelace |

Presupuestos indexados: spend 71.906.976 CPU / 172.021 memoria; mint 321.586.770 CPU / 825.227 memoria. Suma igual al presupuesto del builder. No prueba consumo efectivo independiente.

## Verificación independiente

Entradas: 63,522,482 lovelace; salidas: 62,724,500; comisión: 797,982; diferencia cero. Comisión basal: 44 × 12.652 + 155.381 = 712,069. Presupuesto Plutus: techo(997.248 × 0,0577 + 393.493.746 × 0,0000721) = 85,913. Coincide exactamente. Los tres hashes de identidad se recalcularon con Blake2b-256 de los CBOR registrados y coincidieron.

El estado raíz se referencia sin consumo. El centinela REGISTRY se consume y se reemplaza con su sucesor; se crean nodo y necesidad. Necesidad EQUIPMENT de 12 ADA, pagado cero, destinatario independiente. Compromiso y ORDERS no consumidos. Capital bajo custodia derivado de la secuencia: 20 ADA de principal y 30 ADA de depósitos. Comisión acumulada del protocolo 2,275500 ADA (excluye transferencia basal y faucet).

## Hallazgos y pendientes

- Tamaño 77,22 %; CPU 3,93 % y memoria 6,04 % de límites reportados. Evaluar reference scripts sin cambiar las invariantes.
- Depósitos experimentales de 5 ADA no son mínimos medidos. Costos de inmovilización y recuperación pendientes.
- Lectura raíz evita consumo, pero puede invalidarse por actualización concurrente. Inserciones en mismo intervalo compiten por predecesor; medir conflictos, reintentos y fan-out.
- Una muestra por operación: no estimar p95/p99 ni finalidad. El sondeo de 1 s afecta latencia observada. SQL interno del indexador no medido.
- Versiones reportadas 11.0 (parámetros) y 12.0 (bloque): pendiente reconciliar. Solo devnet, sin fondos reales ni prueba de recuperación.
