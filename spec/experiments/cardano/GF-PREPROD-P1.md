# GF-PREPROD-P1 — División de fondos y conciliación

**Resultado:** observado y comprobado; 8/8 controles, cuatro UTxOs vivos. No se reenviaron transacciones.

Red preprod magic 1; transacción `7bfae219b704241a49912e783ada4ecc68473457354d711b1edddfd4e98dafb8`, bloque 5516827, slot 141315481. Entrada faucet `1a9bec8768a98a2a727181a92db75992863ef64783181d652433b45a2d0aca68#0`, 10.000 ADA. Salidas #0 100 ADA (semilla), #1 80 (infraestructura), #2 10 (colateral), #3 9809,825963 (reserva). Comisión 174037 lovelaces, 424 bytes firmados; 423 reportados por el indexador (diferencia no atribuida). Sin Plutus ni minting.

Auditoría independiente: se deserializaron ambos CBOR, se compararon cuerpos, hash Blake2b-256, firma Ed25519 y hash de clave de pago, comisión 155381+44×424, conservación y cuatro referencias vivas. La evidencia reconciliada mantiene el CBOR y los datos históricos de transacción.

## Evidencia

- Primera observación: SHA-256 `7d94606cd2e93a8e2a8230c1b62b36495c5a1377e7f1e09e2cd0cc83bdad74e4`. 14:18:10.382 UTC; transacción indexada pero consulta por dirección devolvía la entrada antigua. No atribuir definitivamente a caché.
- Conciliación: SHA-256 `4191dd336abafbb30b3dde3a05c7cfde905ff3172561b5c365154491e3aac50a`. 14:21:07.590 UTC; cuatro salidas vivas. En el repositorio el archivo es `preprod-split-2026-12-11T14-17-36-700Z.json`; la copia descargada lleva sufijo (1).

Construcción 1330,267 ms, firma 7,843 ms, envío 258,808 ms, primera observación 29533,679 ms. Consulta de conciliación 270,576 ms, NO tiempo desde envío. El ejecutable sobrescribió la métrica de observación y retuvo el error histórico; conservar las dos copias. La observación por el proveedor no demuestra finalidad ni latencia p95/p99. Las lecturas REST instrumentadas fueron 16 antes de conciliación y 19 acumuladas según evidencia final; no incluyen todas las llamadas internas del SDK. No se midió SQL ni concurrencia.
