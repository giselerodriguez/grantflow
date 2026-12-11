# GF-PREPROD-P7-C-B — Segunda necesidad efectiva

Fecha: 2026-12-11. Red: preprod, magic 1. Estado: observado y conciliado según evidencia aportada; auditoría independiente de archivos satisfactoria.

## Evidencia

- `preprod-second-need-submit-2026-12-11T16-40-25-890Z.json`: SHA-256 `dadc0411dff375738d06acefadc8c29da12eb4edf3903b6d218b6d44569f830d`.
- Candidato P7-C-A: SHA-256 `e1860d4d6db867182dd4d7cddd4be66b23094c48ad32e9aa352ba0c4715f4aaf`.
- Tx: `06c3e542128ba93a359b56fe6b5ad3cff1c8fb220a9c8bdb7982354ac212b736`.
- Bloque 5517249, slot 141324038, índice 13. HTTP 200; valid_contract true.
- CBOR firmado: 1496 bytes, SHA-256 `ad55b2c6d4fd8adc6db8977f86f65cfa67576b57a21fa5c5552a3c40304d9d98`.
- CBOR sin firmar: 1390 bytes, SHA-256 `a728927bb980a342ac4c5131e6aad9a3646a72c256423ea9e7477bfbd7146b2e`.

## Auditoría

19/19 pruebas unitarias informadas por la terminal; 9/9 controles de conciliación. Python recalculó nueve serializaciones de P7-C-A, las tres identidades, hash del cuerpo, firma Ed25519 y hash de la clave pública; cuerpo byte a byte y redeemers iguales entre candidato y firmado. Se verificaron cuatro salidas normales y sus cantidades, datums y conjuntos activos. Se consume sólo el centinela previo y la entrada operativa de A. El sucesor anterior, ambos compromisos, PROJECT, ORDERS y recibo histórico se preservan. El retorno condicional de colateral no está activo. B y beneficiario intactos.

Registro: centinela -> 67021939… -> ab21c18b… -> None. Nueva necesidad: 12 ADA aprobados, cero pagados. Depósito 5 ADA; nuevo nodo 5 ADA.

| Métrica | Valor |
|---|---:|
| Comisión (lovelaces) | 477044 |
| Memoria | 1015995 |
| CPU | 400004701 |
| Firma (ms) | 20.625 |
| Envío (ms) | 1000.624 |
| Aceptación a primera observación (s) | 18.067 |
| Aceptación a conciliación (s) | 26.352 |
| Duración (s) | 31.084 |
| Lecturas instrumentadas | 26 |
| Ciclos de observación | 5 |

Saldo en lovelaces: custodia 78000000 (28000000 capital y 50000000 depósitos), A externo 9821260398, B externo 84573993, beneficiario 12000000, comisiones acumuladas 4165609. Total 10000000000. Diferencia antes/después exactamente 477044. Blockfrost informa 1495 bytes frente a 1496 locales; causa no atribuida.

## Limitaciones

La auditoría comprueba archivos aportados, no una lectura propia del ledger ni finalidad irreversible. Las pruebas off-chain no sustituyen las negativas Plutus. Fan-out sólo instrumentado, sin todas las llamadas internas del SDK; sin p95/p99 ni prueba de concurrencia. SQL no aplica. El centinela y fondos operativos son puntos de contención. La modularización de auditoría mejora, pero transporte REST duplicado y cobertura incompleta; refactorización posterior a P9 en commit separado.
