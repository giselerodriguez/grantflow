# GF-CARDANO-012B-P2 — Registro de necesidades

Fecha: 2026-12-11. Devnet local magic 42. Estado: observado y auditado sobre evidencia, sin conexión independiente al nodo.

## Evidencia

- `saturation-needs-2026-12-11T13-25-31-160Z.json`
- SHA-256 `a3952d47a7d9622a2665711c46bff072b42de210e667fa952c32c3c8ce2f1975`
- Blueprint `81f7eedbeb58312aed7d36268a3a28e3ee6e75bf889716aca36549a5db23bcd4`; política `7475cde65a1a2baff104c2e2222c236794b2d1d762c7fc32951d9c42`.
- Reference script: `8420024e760f67390bab1b7ba3177d22a4f684280e4ac6b7f3b4bb92fbc3e1c9#0`, depósito 49383980 lovelace.
- Raíz: `f3fd8c5da53b678c14f3d35488ae4345b43e5860b946f7859604510e379d1e97#0`.
- Fingerprint final del proyecto informado por el ejecutable: `cef81f6aa54a68992a1ced6073d89b40f084d00e38849498cc02aabd30891f8a`.
- 180/180 controles del ejecutable; verificación independiente de los veinte CBOR, veinte firmas Ed25519, treinta hashes de vectores, referencias de entrada y colateral, mint, datums serializados de salida, suma de exUnits y comisiones, cadena de snapshots y 17 nodos enlazados en orden estricto. No se verificó finalidad ni se volvió a consultar el nodo.

## Transacciones

| Necesidad | Hash | Bytes firmados | Fee (lovelace) | Memoria | CPU | Build (ms) | Envío a observación (ms) |
|---|---|---:|---:|---:|---:|---:|---:|
| EQUIPMENT-013 | `4d061014959151f77e21c36adb664bfe679097684e6cf50220f08fdfdcc712ad` | 1722 | 491852 | 1054789 | 436420393 | 501.869 | 1018.735 |
| EQUIPMENT-014 | `41cc3e5f78148d153ef56c1809b29c8aca173fa666643738c024fa2559321cec` | 1651 | 486681 | 1032002 | 426270082 | 126.56 | 1020.206 |
| EQUIPMENT-015 | `885533a2e16bcdf7cad73c9e29059e0f1ed93dbfec57954682b92b2dc76e627b` | 1626 | 482317 | 1011799 | 397165912 | 149.054 | 1031.594 |
| EQUIPMENT-016 | `fd10430611291e8dd90c076ec5a75f3dbf5b9168ab7160271c0ceeaad19717dd` | 1686 | 488267 | 1032888 | 426194655 | 303.084 | 1023.456 |
| EQUIPMENT-017 | `5f99d8bd471c6aed427bf9d9d8b41fe0e5eac39625a0132de1c0bc1d5c9e4c21` | 1686 | 488267 | 1032888 | 426194655 | 213.718 | 1034.151 |
| EQUIPMENT-018 | `241f444640694a215f9fe6c5badb89f20234071c687ab2aed1869b5558ee5b00` | 1686 | 488267 | 1032888 | 426194655 | 115.578 | 1021.276 |
| EQUIPMENT-019 | `bcc6d3dc92401056a4a56e10a5e4f4e5ba51db3734b70247b8668f8097b3191f` | 1686 | 488698 | 1037082 | 428820132 | 274.664 | 1018.877 |
| EQUIPMENT-020 | `94421a8e076e5003b59b8e94f55860ae55112e255fe8f93c5403618fc45022fb` | 1651 | 486354 | 1029132 | 424037109 | 184.718 | 1017.841 |
| EQUIPMENT-021 | `c8929b85373d46b3858c0822333e28f12b44298cbdf1caaf66e54ae789cd76a0` | 1686 | 488698 | 1037082 | 428820132 | 178.725 | 1018.5 |
| EQUIPMENT-022 | `fc3d71149f174f1fae73bced13360f247726445cb1eaa0673c6033779f976c0c` | 1686 | 488267 | 1032888 | 426194655 | 174.387 | 1019.779 |

Total comisiones 4877668 lovelace, memoria acumulada 10333438, CPU acumulada 4246312380 (sumas de diez transacciones, no presupuesto de una sola). Bloques 23380–23392. Duración 13.818 s. Lecturas de alto nivel 363 (310 fetchAddressUTxOs, 50 consultas transaccionales, 3 parámetros/red). No son conteos SQL ni HTTP internos. No hay muestra suficiente de p95/p99 ni medición bajo concurrencia.

## Estado

210 ADA aportados = 36 desembolsados + 0 devueltos + 174 disponibles. 230 ADA depósitos técnicos, custodia 404 ADA (46 estados). 16 necesidades, 10 nuevas pendientes, 100 ADA aprobados nuevos y 0 pagados nuevos. 17 nodos del registro. Reference script separado: 49.383980 ADA. Capital técnico total 279.383980 ADA. T dispone de 85.122332 ADA operativos (último cambio #3) y 10 ADA de colateral separado. Comisiones acumuladas de la serie 19.593746 ADA, incluyendo publicación, excluyendo faucet. No se gastó capital de compromisos en el registro.

## Interpretación

El registro creció de 7 a 17 nodos sin tendencia creciente visible en exUnits. Es consistente con validación del intervalo local, pero no constituye prueba de complejidad asintótica ni del costo de búsqueda off-chain. Primera transacción consolida dos entradas de T; todas las demás encadenan su cambio. Posición de las entradas y forma de los datums son variables adicionales. La auditoría exhaustiva amplifica el fan-out; no adoptar ese patrón en producción. Los límites reportados siguen siendo 16384 bytes, 16500000 memoria, 10000000000 CPU. La evidencia informa parámetros 11.0 y bloque 12.0, divergencia a conservar.
