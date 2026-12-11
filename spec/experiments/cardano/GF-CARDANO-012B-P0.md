# GF-CARDANO-012B-P0 — Fondeo del laboratorio

Fecha: 2026-12-11. Resultado: `funded_pending_state_registration`.

Evidencia: `runs/saturation-funding-2026-12-11T13-08-35-922Z.json`.
SHA-256: `7adb7c5563727294d4d529208e26c6c55f4396113c437047a6cd9ee5fe3e01d8`.

## Resultados

| Rol | Fondos operativos (ADA) | Colateral (ADA) | UTxOs |
|---|---:|---:|---:|
| E | 100 | 10 | 2 |
| F | 100 | 10 | 2 |
| G | 100 | 10 | 2 |
| H | 100 | 10 | 2 |
| T | 190 | 10 | 3 |
| Total | 590 | 50 | 11 |

Once solicitudes observadas; once referencias distintas. Se recalcularon los cinco fingerprints a partir de las salidas públicas, se verificó el hash de pago extraído de cada dirección y la correspondencia de importes y referencias entre solicitudes y UTxOs finales. Se verificaron los hashes de 011D y del log de 012A. Los snapshots antes/después coinciden entre sí y con 011D. Sin acceso directo al devnet para corroborar la observación del indexador.

El fondeo es externo: permanecen 22 estados, 124 ADA de custodia, 50 aportados, 36 desembolsados, 14 disponibles, 110 de depósitos técnicos. D y el reference script se preservan según el control del ejecutable.

## Métricas

Fondeo: 12.511,469 ms. 11 observaciones, una consulta de observación por solicitud. Media 1.130,503 ms; mínimo 1.120,920 ms; máximo 1.146,719 ms. 31 lecturas de UTxOs, 3 REST adicionales: 34 llamadas de alto nivel. No son mediciones HTTP internas ni SQL. No se infiere p95/p99 ni finalidad. No se contabilizaron las comisiones del faucet; el programa no firmó ni envió transacciones GrantFlow.

## Continuación

P1 registra E/F/G/H con 40 ADA cada uno y 5 ADA de depósito. T queda intacto. P2 registra diez necesidades. No repetir el faucet.
