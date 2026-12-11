# GF-PREPROD-P6-A — Evaluación de primera liquidación

Fecha: 2026-12-11. Red preprod, magic 1. Estado: candidato auditado, no firmado ni enviado.

## Evidencia

- `preprod-settlement-evaluation-2026-12-11T15-46-57-964Z.json`
- SHA-256: `93dce29b7bbd1ad2fa348c3f492632d225748edb76d4171ab683ea7729efff56`
- CBOR sin firmar SHA-256: `99b1c1131635c415fa737094936cf743535e528355ab8df52aa7ec53b8bc62d2`
- Hash del cuerpo: `ccf604717b2f9f4d2cf390a2908e409623a8980424059b4ca8110a551ca8a0dd`
- Policy: `98ea65bfb96b22cad769975767cbe2426d93da243577322c3bec34bc`
- Orden: `916a7fe1f4384cc85b2914c633ed0f9849f35025d95541e5520b885bfa7657ed`
- Recibo: `9135f1ed393568fa7f00b1ac0ffb8e22a0c50889bb539c25f95e2c2d1802c5db`
- Contenido: `5b334477158a5191cacd7d9318d0a98ec3a8b2e05b4084ddd7251e38f8589660`
- Pago: `addr_test1vz3feh9wj8gcwtpltq66qjhdzcnm2l8swq25nphx529qs8cdqx2h2`

## Auditoría independiente

Python: 9/9 serializaciones deserializadas y sus SHA-256 verificados; hash del cuerpo final; continuidad de siete archivos anteriores y snapshots P5-B; tres vectores de identidad reconstruidos a partir de P4-B y P5-B; cinco datums de salida (incluido pago), cuatro redeemers, NFT del recibo y referencias exactas; conservación y comisión recalculadas. Snapshots wallet/project/recipient sin cambios, destinatario inicialmente vacío. Dos evaluaciones iguales y coincidentes con los presupuestos del CBOR. No es una consulta independiente al ledger ni una prueba de firma efectiva.

| Redeemer | Memoria | CPU |
|---|---:|---:|
| SPEND:0 anchor | 1938465 | 809090534 |
| SPEND:1 ORDERS | 148479 | 55265410 |
| SPEND:2 NEED | 152673 | 57890887 |
| MINT:0 | 122960 | 42644391 |
| Total | 2362577 | 964891222 |

CBOR unsigned 2085 B; firmado estimado 2191 B. Fee 626050 lovelaces = 251785 base + 205890 ejecución + 168375 referencia. Colateral previsto 939075, retorno 9060925 sólo en caso de fallo; si válida, UTxO original de 10 ADA preservado.

Entradas normales: 35000000 de contrato + 48371099 externos. Salidas normales: 13000000 compromiso, 5000000 necesidad, 5000000 ORDERS, 5000000 recibo, 12000000 pago y 42745049 cambio; fee 626050. Conservación exacta. Custodia total posterior prevista 43 ADA, capital disponible 8, depósitos 35; beneficiario 12 ADA, fees acumulados 3.091381 ADA, wallet externo 9941.908619 ADA (incluye referencia y colateral).

## Rendimiento

Construcción 2348.963 ms; evaluaciones 412.844 y 34.115 ms; total 5.681 s; 8 lecturas REST instrumentadas (6 por dirección, genesis y parámetros); llamadas internas del SDK no necesariamente incluidas. Anchor 82.05% memoria y 83.85% CPU. Contención potencial por compromiso, necesidad, predecesor ORDERS y funding; lectura de raíz/referencia puede quedar obsoleta si se consume concurrentemente. No hay pruebas de carga, p95/p99, concurrencia o SQL en esta etapa. Comparación histórica Yaci inline 13382 B y fee 950302 frente a estimación 2191 B y 626050; no es comparación causal controlada.
