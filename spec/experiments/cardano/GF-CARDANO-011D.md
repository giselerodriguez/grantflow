# GF-CARDANO-011D — Liquidación múltiple efectiva mediante reference script

**Dictamen:** satisfactoria en el devnet local; observación por indexador, no finalidad de consenso. No constituye certificación de seguridad ni de producción.

## Evidencia y continuidad

- Archivo: `runs/reference-script-settlement-2026-12-11T12-52-55-781Z.json`.
- SHA-256: `ad96deed23cab171bec307088dd4f39aa30d49e6b7af44008eaa4a5906185973`.
- Transacción: `9b983b417acabad87f6ca07e490245d1c825be168dafc188004114b61a54c9a6`.
- Bloque 21426, slot 41873, magic 42.
- SHA-256 del CBOR firmado: `0b07bd43209f8756d2969b718961c1a91e200b2c9a48de7876b61ba57ebeeb11`.
- Evidencias 010C-R2, 011A, 011B y 011C recalculadas y contrastadas con los hashes declarados. Definición y CBOR sin firmar idénticos a 011C. Tres firmas Ed25519 válidas, verificadas sobre Blake2b-256 del cuerpo serializado; hashes de claves coinciden con los tres firmantes requeridos. No hay testigo de script inline.
- Referencias: PROJECT `68f47cae82afbe6afb9a9d3231fe2abd49ef97b5804c4c5f00f80452dc861606#0` y script `8420024e760f67390bab1b7ba3177d22a4f684280e4ac6b7f3b4bb92fbc3e1c9#0`. Identidad criptográfica del script contrastada con el CBOR devuelto por el indexador. Ninguna referencia consumida según evidencia.

## Contabilidad y estados

| Concepto | Antes (ADA) | Después (ADA) |
|---|---:|---:|
| Aportado | 50 | 50 |
| Desembolsado | 18 | 36 |
| Reembolsado | 0 | 0 |
| Disponible | 32 | 14 |
| Depósitos técnicos | 105 | 110 |
| Custodia | 137 | 124 |

A: 20/20 desembolsado; B: 10/10; C: 6/20. Seis necesidades satisfechas. 22 estados finales, 14 salidas nuevas (9 del protocolo, 4 pagos y cambio). Ocho entradas de script y una convencional. Salidas #0–2 compromisos, #3–6 necesidades 009–012, #7 predecesor ORDER-005, #8 recibo ORDER-006, #9–12 pagos 3/4/5/6 ADA, #13 cambio C 24,473284 ADA. El depósito de D (49,383980 ADA) no se consume. Colateral de C 10 ADA preservado; total declarado 2,310570 ADA, devolución contingente 7,689430 ADA. Conservación de todos los activos verificada con la acuñación del recibo, y del ADA: 103013664 = 101473284 + 1540380 lovelaces. Estados de A, B y D externos sin cambios según fingerprints.

## Costos

| Variable | Valor |
|---|---:|
| CBOR sin firmar | 5425 B |
| CBOR firmado | 5733 B |
| CPU | 4644062230 |
| Memoria | 10910487 |
| Base/tamaño | 407633 lovelace |
| Plutus | 964372 lovelace |
| Referencia | 168375 lovelace |
| Comisión efectiva | 1540380 lovelace |

Presupuestos por redeemer de CBOR e indexador coinciden. Comisión exacta recalculada con los parámetros registrados. Ocupación tamaño 34,99%, CPU 46,44%, memoria 66,12%. Ancla: 3502812057 CPU, 8027806 memoria. Comisiones acumuladas protocolo 12,348793 ADA; incluyendo publicación 13,011186 ADA (sin faucet ni transferencia basal). Capital técnico total 159,383980 ADA. Comisión de esta operación / principal liquidado: 8,56%, no generalizable a otros importes.

## Auditoría técnica

- 19/19 controles reportados; comprobación independiente adicional de firmas, hashes, datums y cantidades de las 14 salidas contra CBOR, conservación, referencias, presupuestos, 22 UTxOs finales y custodia. No se reejecutó un nodo.
- Construcción 987,837 ms; firmas 45,444 / 34,620 / 45,079 ms; combinación 2,065 ms; envío 41,600 ms; envío a indexador 1054,714 ms; total 2618 ms. 29 llamadas de lectura instrumentadas (21 fetchAddressUTxOs); no equivale a fan-out HTTP ni SQL. Sin p95/p99 o carga concurrente.
- El indexador retorna required_signers=null aunque el cuerpo incluye tres claves. Parámetros reportan 11.0 y bloque inicial 12.0, discrepancia preexistente. No se infiere finalidad.
- Concurrencia: ocho estados de script consumidos, raíz y script compartidos en lectura. No se midieron contención ni reintentos.
- Complejidad: memoria es el recurso más ocupado en esta muestra, no se conoce la frontera. No se modificaron contratos ni límites. La saturación se estudiará primero con fixtures sintéticos y después mediante evaluación transaccional sin envío en devnet.
