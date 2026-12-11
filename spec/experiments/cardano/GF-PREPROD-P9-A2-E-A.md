# GF-PREPROD-P9-A2-E-A — Evaluación del compromiso E

Fecha: 2026-12-11. Red: preprod, network magic 1. Candidato evaluado, no firmado ni enviado.

## Evidencia y trazabilidad

- Archivo: `preprod-saturation-commitment-e-evaluation-2026-12-11T18-27-12-109Z.json`.
- SHA-256: `0a14bbadb1fdebde2c45ee2974f6e852894a9753e6911ed1f527437e42b823b4`.
- Predecesor: D-B, SHA-256 `cb4442b9e6c43268f2148d98ba605538e0da2ec2af3a22cc91b843cc5f873d8e`.
- Hash del cuerpo: `3c7a624aee2c1f9b31f66cc61be98472d8915804d99f6f4f4e5fcebfd3ed115d`.
- SHA-256 CBOR sin firma: `66a4a031b5370666a8566de4ea09a8f1b28fc31058d41f94463b5861fa70523b`.
- Identidad de compromiso: `de7d901e660903a62e3cab23d02d9371102e83f136946512e937b075a984c67f`.
- Agreement de compromiso: `3a2561d8b4f9892657a63393a04e2d50d10005298514f4685c5e9a3992d6b64d`.

## Auditoría independiente

Python: 9/9 hashes y longitudes de serializaciones, deserialización, hash de cuerpo, vectores de identidad y acuerdo, continuidad exacta de snapshots con D-B, raíz PROJECT contador 4→5, mint único, dos firmantes requeridos A/E, dos entradas, referencia y colateral, datums de salida y redeemers, conservación de valor y comisión. Ambos presupuestos del evaluador coinciden con el CBOR final. Los nueve conjuntos y 15 estados están inalterados durante la evaluación. No se verificó independientemente el script-data hash ni se repitió la evaluación o consultó el ledger. Las 43 pruebas de regresión del registro D-B fueron satisfactorias; no se repitieron para E-A (sin cambios de código).

| Salida | Lovelace |
|---|---:|
| PROJECT | 5000000 |
| COMMITMENT E | 45000000 |
| Cambio E | 54573993 |
| Comisión | 426007 |
| Total | 105000000 |

Colateral 10 ADA, total condicional 639011 lovelace, retorno condicional 9360989. Principal 40 ADA, depósito 5 ADA. No existen firmas reales de E aún.

## Medidas

| Indicador | Valor |
|---|---:|
| SPEND:0 memoria / CPU | 145849 / 60039749 |
| MINT:0 memoria / CPU | 425167 / 156647628 |
| Total memoria / CPU | 571016 / 216687377 |
| CBOR sin firma / firmado previsto | 1013 / 1220 B |
| Comisión base / ejecución / referencia | 209061 / 48571 / 168375 lovelace |
| Construcción | 2258.400 ms |
| Evaluación 1 / 2 | 370.109 / 24.522 ms |
| Duración | 8085 ms |
| Lecturas REST explícitas | 20 |

Comparación B/C/D/E: presupuestos idénticos con igual forma transaccional. No prueba complejidad universal ni rendimiento de producción. SQL no aplica; p95/p99, concurrencia y fan-out completo del SDK pendientes. PROJECT compartido serializa registros. Código histórico congelado; se reutilizan los auditores puros y se reutiliza el registrador D–G. Sin cambios Aiken.

Resultado: candidato apto para proceder al registro experimental tras el preflight local, condicionado a la vigencia del estado y parámetros.
