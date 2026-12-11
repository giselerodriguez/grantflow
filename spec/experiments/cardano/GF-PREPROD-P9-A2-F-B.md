# GF-PREPROD-P9-A2-F-B — Registro efectivo de F

Fecha: 2026-12-11. Red: preprod (magic 1). Resultado: observado y conciliado; auditoría independiente de evidencia satisfactoria.

## Evidencias

- `preprod-saturation-commitment-f-submit-2026-12-11T18-41-30-450Z.json`: SHA-256 `2e1b89e4772fa51a217cb37aff4e3ef7184d89e0a4d31c279ebab0676bc7d364`.
- Candidato F-A: SHA-256 `4bcac50a837ffe0b310c5a115ca26d9e60eb3c25be7caaa3ed0d94f3138c2b36`.
- Predecesor E-B: SHA-256 `8f4b544e38a32d957837bdd19f47300a8b08defdf2708169d91f9e14ce61954c`.
- Transacción `5a04f3614dedeaccbc8426b8536929c6b9616bf41e419b17c5892e3878519aa4`, bloque 5517547 (`be0d890fd6a48acbaeef63e44b80c4c51caaeeb8f2aaf34a31dc7fd8a1f26f80`), slot 141331337, índice 18.
- Compromiso `1ec051decc16095227f7b3bb9f7486b6ee1694148f48450e0927a5d85d29b60e`.
- CBOR sin firmar SHA-256 `d3fde193cef41fd05a555c087468ce05ef292eb5aa986421c540f235b35f2b47`; firmado `7ceecfba34ccae612a1af6d806fe4fc818f0a68abc58008f1ea39e0b74e81957`.

## Auditoría

Se ejecutó un decodificador CBOR independiente en Python, con comprobación de las nueve serializaciones de F-A, cinco hashes antecedentes, identidades, cuerpo firmado idéntico byte a byte, dos firmas Ed25519 verificadas contra el hash del cuerpo y autoridades A/F, redeemers y presupuestos idénticos, mint único y conciliación de nueve conjuntos. Los 14 controles informados por el registrador son verdaderos. Las entradas indexadas normales, de referencia y de colateral coinciden con las previstas; las tres salidas normales coinciden con el estado posterior. La salida de retorno de colateral de 9,360989 ADA no está activa. La raíz anterior se consume, el contador pasa de 5 a 6 y quedan 17 estados contractuales. Se preservan los estados anteriores, pagos, referencia y colaterales.

| Salida | ADA |
|---|---:|
| PROJECT #0 | 5 |
| COMMITMENT #1 | 45 (40 principal + 5 depósito) |
| Cambio F #2 | 54,573993 |
| Comisión | 0,426007 |

Conservación normal: 105 ADA de entradas = 104,573993 ADA de salidas + 0,426007 ADA de comisión.

## Conciliación global (ADA de prueba)

| Concepto | ADA |
|---|---:|
| A externo | 9254,837288 |
| B externo | 84,573993 |
| C–F externo (cada uno) | 64,573993 |
| G externo | 110 |
| Principal disponible | 176 |
| Depósitos contractuales | 85 |
| Pagos | 24 |
| Comisiones acumuladas | 7,292747 |
| Total | 10000 |

Capital comprometido 200 = 24 desembolsado + 0 reintegrado + 176 disponible. Custodia 261 ADA. Diferencia global: 0 lovelaces.

## Recursos y latencia

- SPEND:0: 145849 memoria, 60039749 CPU. MINT:0: 425167 memoria, 156647628 CPU. Total 571016 memoria, 216687377 CPU.
- 1013 B sin firma, 1220 B firmado, 1219 B según indexador (discrepancia de 1 B sin causa confirmada).
- Firma A 25,437 ms; F 10,859 ms; unión 3,876 ms; envío 403,570 ms; aceptación a primera observación 51,438 s; aceptación a conciliación 54,133 s; total 60,634 s.
- Lecturas REST instrumentadas: 41 (1 genesis, 1 epochs, 27 addresses, 12 txs). 10 ciclos de observación.
- Presupuestos idénticos a B, C, D y E para la misma forma de transacción. No demuestra O(1) ni permite inferir p95/p99. La raíz compartida sigue serializando registros.

## Próxima etapa

G-A: evaluar 40 ADA usando la evidencia F-B y su SHA-256. Identidad prevista, calculada con Blake2b-256 sobre el vector CBOR de la raíz F#0: `e3a3f8c5f49f2f45a3feeda07d6b4bc3cdcea582b97296d1046a3a860d710c62`. Contador 6 a 7; 17 a 18 estados. Sin modificación de código.

## Alcance

Auditoría offline de los archivos aportados, no consulta nueva al ledger, no reevaluación Plutus ni recálculo independiente del script-data hash. Las 43 pruebas previas no se repitieron. Pendientes mediciones de concurrencia, percentiles y tráfico interno del SDK. No se modifica Aiken ni los ejecutables.
