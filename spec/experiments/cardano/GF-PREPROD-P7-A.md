# GF-PREPROD-P7-A — Fondeo de B

Estado: observado y conciliado; auditoría independiente de evidencia satisfactoria. Red preprod, magic 1. Solo ADA de prueba.

- Evidencia: `preprod-funder-funding-2026-12-11T16-05-44-114Z.json`.
- SHA-256: `e053432729fa8950e6f4a5fc111f4c58a342b83678e13886d4fceb135967fe4e`.
- Tx: `34c4f674af8fc548106d1130636288f38a5bc9da6dc70c261ce5fee7aa09de5a`, bloque 5517142, slot 141321954.
- CBOR firmado SHA-256: `0f0e66794683b9270c19996a08ab072d634c1be3ca27e026d6df9c773b1e182a`.
- 11/11 controles reportados; firma Ed25519, hash de cuerpo, continuidad P6, entradas/salidas, conservación y estados antes/después comprobados independientemente con Python.
- Una entrada; tres salidas: B operativo 100 ADA (#0), B colateral 10 ADA (#1), A reserva 9699,654786 ADA (#2). Fee 171177 lovelaces = 155381 + 44×359. Sin Plutus. CBOR 359 B, índice 358 B; diferencia pendiente de atribución.
- A externo 9831,737442 ADA; B externo 110; custodia 43; receptor 12; comisiones acumuladas 3,262558; total 10000 ADA.
- Proyecto (7 UTxOs), referencia, colateral A y pago anterior intactos. Autoridad B `87d73b5064590f59633d642a86b7863b14207e8c6469337aac452b29` distinta de A y receptor. Fondeo no equivale a compromiso contractual ni a prueba de firma B.
- Construcción 1275,955 ms; firma 5,278 ms; envío 955,042 ms; primera observación tras aceptación 11,591 s; conciliación 20,093 s; total 25,942 s; 24 lecturas instrumentadas; 4 ciclos. No p95/p99 ni medición bajo carga.
- Alcance: auditoría de archivos aportados, no consulta independiente de red ni finalidad irreversible. Origen de fondos común; autoridades de prueba separadas.

## Calidad de código y cierre

Revisión estática del snapshot main(2) y 12 scripts P0–P7-A: 1425 líneas físicas, 11 decodificadores CBOR y 12 funciones REST propias. Algunas líneas superan 2000 caracteres. Aiken está separado por responsabilidades; la infraestructura experimental JS presenta duplicación y problemas de legibilidad. Preservar ejecutables históricos, separar componentes reutilizables y probar equivalencia con fixtures, no abstraer antes de verificar. P7-B-A separa un auditor puro del driver; aún queda consolidación general. No cambiar blueprint en esta campaña. Propuesta: checkpoint P0–P9 con evidencia sanitizada; refactor posterior en commit independiente, con pruebas de regresión y sin reenvío de experimentos históricos. Revisar git diff/status e ignorados antes de staging.
