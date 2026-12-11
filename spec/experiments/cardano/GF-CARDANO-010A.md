# GF-CARDANO-010A — Tercer compromiso independiente

**Dictamen:** aprobado funcionalmente sobre evidencia del indexador de Yaci, sin certificar finalidad ni seguridad integral. Devnet magic 42, contrato 04-F sin cambios, test ADA.

## Evidencia y trazabilidad

- Archivo: `runs/third-funder-commitment-2026-12-11T11-44-18-377Z.json`.
- SHA-256 recalculado: `d55023e6a1113638100cbb87f16b23f34812b900a2bf6fc5575dd7f95625ff70`.
- SHA-256 009B recalculado: `3c7efd65a574211fa993490df740ea874ad3d41ea03705cc70d95eb18de10a12` (coincide con 010A).
- SHA-256 blueprint recalculado: `81f7eedbeb58312aed7d36268a3a28e3ee6e75bf889716aca36549a5db23bcd4`.
- Tx: `68f47cae82afbe6afb9a9d3231fe2abd49ef97b5804c4c5f00f80452dc861606`, bloque 17310, slot 37757, `invalid:false`.
- Hash Blake2b-256 del cuerpo CBOR sin firma recalculado sobre bytes originales: coincide con tx ID.
- Identidad compromiso Blake2b-256 del vector serializado: `06d9d23b66224d629ac281d5eaf9703cb5193ebc3420358793dc1df5ff9328c6` (coincide).
- Financiador C: `527f712e7ea7218e7a34fadc42b61ad816533e38f16f838cacf98989`, distinto de A, B y del destinatario.
- 16/16 controles registrados. La evidencia reporta firma y envío exitosos. No incluye CBOR firmado completo: no se verificaron firmas individuales de manera independiente.

## Transición financiera

| Concepto | Antes | Después | Unidad |
|---|---:|---:|---|
| Capital aportado | 30 | 50 | ADA |
| Desembolsado | 18 | 18 | ADA |
| Reembolsado | 0 | 0 | ADA |
| Disponible | 12 | 32 | ADA |
| Depósitos técnicos | 60 | 65 | ADA |
| Custodia | 72 | 97 | ADA |
| UTxOs del protocolo | 12 | 13 | UTxO |

C aporta 20 ADA, depósito de 5 ADA y comisión de su billetera externa. Saldo externo observado en cambio: 74,249708 ADA; UTxO de colateral separado: 10 ADA. A y B conservados según comprobaciones del ejecutable. Entrada PROJECT 5 ADA + entrada C 100 ADA = salida PROJECT 5 ADA + compromiso C 25 ADA + cambio C 74,249708 ADA + comisión 0,750292 ADA. Conservación recalculada: 105000000 = 104249708 + 750292 lovelace. Nuevo contador PROJECT 3; referencias PROJECT y COMMITMENT_C: tx 010A #0 y #1. A/B no consumidos. Hay 14 etiquetas de referencias, una corresponde al pago externo de 009B, por lo que son 13 estados del protocolo.

## Recursos y latencia

| Métrica | 009A | 010A |
|---|---:|---:|
| Bytes firmados reportados | 12407 | 12407 |
| Bytes sin firma | 12200 | 12200 |
| CPU | 216687377 | 219312854 |
| Memoria | 571016 | 575210 |
| Comisión (lovelace) | 749860 | 750292 |
| Build (ms) | 500,816 | 557,712 |
| Submit a observación (ms) | 1046,219 | 1025,179 |

Presupuestos 010A: spend[1] 150043 memoria / 62665226 CPU; mint[0] 425167 / 156647628. Sumas 575210 / 219312854 coinciden. Comisión base 155381+44×12407=701289; ejecución ceil(575210×0,0577+219312854×0,0000721)=49003; total 750292. Tamaño sin firma recalculado 12200 B, firmado reportado 12407 B (75,73% del máximo 16384). Margen 3977 B. Colateral declarado 1125438 lovelace = 150% comisión, no consumido en transacción válida según evidencia. Acumulado de comisiones de operaciones del protocolo: 7,572369 ADA, excluye faucet y transferencia basal.

Duración completa 4,218 s según timestamps. Fondeo observado en primera consulta de 5,213 ms después de dos solicitudes al faucet; ese tiempo no incluye las llamadas al faucet. No confundir con latencia total de fondeo. El problema de 009A no se reprodujo; su causa sigue abierta.

## Hallazgos y límites

- Registro mantiene tamaño al incorporar C. Cambian índice del spend y contexto, no atribuir variaciones sólo a cardinalidad.
- Sigue discrepancia 11.0 en parámetros y 12.0 en bloque; `required_signers:null` en indexador, no equivale a ausencia de firmantes. Sin acceso directo al nodo o CBOR firmado no se certifica el ledger.
- Contención potencial sobre PROJECT para registros simultáneos; liquidación lee PROJECT. Sin prueba de concurrencia.
- Fan-out y costos SQL del indexador no medidos integralmente. No hay p95/p99, carga pública ni tiempos de finalidad. No inferir O(1) off-chain a partir de tamaño constante de dos registros.
- El capital disponible y los depósitos técnicos están separados; aún no se implementan refund/cierre. No usar fondos reales.

## Próximo escenario 010B

Registrar cuatro necesidades nuevas (3/4/5/6 ADA) en EQUIPMENT. Reutilizar destinatario de prueba para aislar cardinalidad y no añadir gestión de claves. La autoridad A aprueba y C paga desde su saldo externo: cuatro registros independientes, cada uno consume un predecesor y añade dos estados de 5 ADA, sin gastar compromisos. Se espera custodia 137 ADA (32 principal + 105 depósitos), 21 UTxOs de protocolo, sin alterar aportes ni desembolsos. No se trata de una liquidación. El costo de depósitos no se confunde con comisión. No se ejecutó 010B en este entorno.
