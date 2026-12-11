# GF-PREPROD-P9-A2-D-A — Evaluación del compromiso D

Fecha: 2026-12-11. Red: preprod, network magic 1. Candidato evaluado, no firmado ni enviado.

## Evidencia y trazabilidad

- Archivo: `preprod-saturation-commitment-d-evaluation-2026-12-11T18-13-08-561Z.json`.
- SHA-256: `cf05e23e313c96c5b63c64f1af100813ccc891cdbe800f05f5f178747d351891`.
- Predecesor: C-B, SHA-256 `220df85a4f11d8ffc03b4a950fe6c8d87995a811b72f70a6ee56ff48757e25b6`.
- Hash del cuerpo: `833595a5a5605d9221f051576e86345e6dae6a95842214d0e46d345fbe43ddbd`.
- SHA-256 CBOR sin firma: `c45cecf9aa0ec3379665b2e39066b6f7c10582986bfd5acdfe4987b42c4ecb17`.
- Identidad de compromiso: `35ef6cbc978fa1d491436ee723badeb83b1a4fa7bf1fc8e1c083c3d9968a7876`.
- Agreement de compromiso: `2f2c528ef4a6a11ede10dac007fc983d1f300ca35b3fb8b25449a4b14f67d2f3`.

## Auditoría independiente

Python: 9/9 hashes y longitudes de serializaciones, deserialización, hash de cuerpo, vectores de identidad y acuerdo, continuidad exacta de snapshots con C-B, raíz PROJECT contador 3→4, mint único, dos firmantes requeridos A/D, dos entradas, referencia y colateral, datums de salida y redeemers, conservación de valor y comisión. Ambos presupuestos del evaluador coinciden con el CBOR final. Los nueve conjuntos y 14 estados están inalterados durante la evaluación. No se verificó independientemente el script-data hash ni se repitió la evaluación o consultó el ledger. Las 32 pruebas del usuario fueron satisfactorias.

| Salida | Lovelace |
|---|---:|
| PROJECT | 5000000 |
| COMMITMENT D | 45000000 |
| Cambio D | 54573993 |
| Comisión | 426007 |
| Total | 105000000 |

Colateral 10 ADA, total condicional 639011 lovelace, retorno condicional 9360989. Principal 40 ADA, depósito 5 ADA. No existen firmas reales de D aún.

## Medidas

| Indicador | Valor |
|---|---:|
| SPEND:0 memoria / CPU | 145849 / 60039749 |
| MINT:0 memoria / CPU | 425167 / 156647628 |
| Total memoria / CPU | 571016 / 216687377 |
| CBOR sin firma / firmado previsto | 1013 / 1220 B |
| Comisión base / ejecución / referencia | 209061 / 48571 / 168375 lovelace |
| Construcción | 2238.828 ms |
| Evaluación 1 / 2 | 395.620 / 17.544 ms |
| Duración | 7700 ms |
| Lecturas REST explícitas | 20 |

Comparación B/C/D: presupuestos idénticos con igual forma transaccional. No prueba complejidad universal ni rendimiento de producción. SQL no aplica; p95/p99, concurrencia y fan-out completo del SDK pendientes. PROJECT compartido serializa registros. Código histórico congelado; se reutilizan los auditores puros y se generaliza el registrador D–G. Sin cambios Aiken.

Resultado: candidato apto para proceder al registro experimental tras el preflight local, condicionado a la vigencia del estado y parámetros.
