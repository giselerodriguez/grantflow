# GF-PREPROD-P5-B — Registro efectivo de la primera necesidad

## Resultado

`observed_and_checked`. Preprod (magic 1), epoch 330. Evidencia: `preprod-need-submit-2026-12-11T15-40-14-541Z.json`.

- SHA-256 de evidencia: `83579e9a2fa00da2fd423b7ee0cd6285733bd79cd81d3ad8cb3e2ac0fafdeff9`.
- Transacción: `d735e220f7950cda3966b04f7ca3af1a5745d944efae65bd3456300bfeebb03a`, bloque 5517066, slot 141320429.
- Policy: `98ea65bfb96b22cad769975767cbe2426d93da243577322c3bec34bc`.
- CBOR firmado SHA-256: `4eee75d4939167ab142429ee89caf6e551645190db286c54e533e1be0fe57734`.
- Candidato P5-A: `c2ae5e0d3374edd32e0993672267d34520d6b48e99e05e1151b0eba0cfc82054`.

## Auditoría independiente

Python: nueve serializaciones de P5-A, tres vectores de identidad, hash de cuerpo, firma Ed25519 sobre ese hash, igualdad del cuerpo y redeemers con P5-A, mint exacto, datums y hashes, conservación, comparación de conjuntos de UTxOs previos/posteriores. Los siete controles de ejecución reportados son verdaderos. REGISTRY anterior y financiación consumidos; PROJECT, COMMITMENT, ORDERS, colateral, reference script y reserva preservados. El retorno de colateral no existe como UTxO activo al ser válida la transacción.

| Salida | Índice | Lovelaces |
|---|---:|---:|
| REGISTRY | 0 | 5000000 |
| REGISTRY_NODE | 1 | 5000000 |
| NEED | 2 | 5000000 |
| Cambio | 3 | 48371099 |

Necesidad EQUIPMENT-001: aprobado 12 ADA, desembolsado 0. Capital financiero disponible 20 ADA, depósitos contractuales 30 ADA, custodia 50 ADA. Saldo externo 9947,534669 ADA (incluye colateral y referencia); comisiones acumuladas 2,465331 ADA. Total 10000 ADA.

## Métricas

| Métrica | Valor |
|---|---:|
| Comisión (lovelace) | 475236 |
| Memoria | 1013563 |
| CPU | 398239659 |
| CBOR firmado local (B) | 1461 |
| Tamaño Blockfrost (B) | 1460 |
| Firma (ms) | 20,781 |
| Envío (ms) | 278,834 |
| Envío aceptado a primera observación (s) | 23,485 |
| Envío aceptado a conciliación (s) | 30,897 |
| Duración total (s) | 33,958 |
| Lecturas REST instrumentadas | 18 |
| Ciclos de observación | 6 |

La diferencia de tamaño no está atribuida. La auditoría opera sobre evidencia proporcionada, no consulta independiente al ledger ni prueba de finalización irreversible. No se infieren p95/p99 ni costo SQL del proveedor. P6-A evaluará la liquidación sin firma ni envío.
