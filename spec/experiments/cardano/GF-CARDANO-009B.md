# GF-CARDANO-009B — Liquidación conjunta con dos financiadores

Fecha: 2026-12-11. Entorno: Yaci DevKit local, magic 42, ADA ficticios, contrato 04-F Plutus V3, script inline.

## 1. Dictamen

Aprobado funcionalmente para el escenario observado: una transacción válida registrada por el indexador, con dos compromisos de financiadores distintos, dos líneas de asignación y un pago de 3 ADA a una necesidad. Los doce controles del ejecutable retornaron true. No implica certificación integral de seguridad ni finalidad de consenso.

- Evidencia: `runs/cofunding-settlement-2026-12-11T11-37-15-883Z.json`
- SHA-256 recalculado: `3c7efd65a574211fa993490df740ea874ad3d41ea03705cc70d95eb18de10a12`
- Transacción: `45e44a918475cab04f82f322262010052b611c5ab896bdc0f3c94b45abac05a6`
- Bloque 16886, slot 37333, `invalid: false`.
- SHA-256 de 009A: `8bcb825e3809c500dc4b637853fd366bb613dd34735a65b1a7a37337c9fc0763` (recalculado y coincidente).
- SHA-256 de 008: `d10b571e590dcf9dce68fdb2da7479513afc9c59f4204ea7c3392ef27d12bb5c` (recalculado y coincidente).
- Blueprint: `81f7eedbeb58312aed7d36268a3a28e3ee6e75bf889716aca36549a5db23bcd4` (recalculado y coincidente).
- Política: `7475cde65a1a2baff104c2e2222c236794b2d1d762c7fc32951d9c42`.

## 2. Revisión independiente

Se decodificó el CBOR sin firma conservando los bytes originales del cuerpo. Blake2b-256 del cuerpo coincide con el hash de transacción. Se verificaron los 13.896 bytes sin firma, ambos firmantes requeridos, las cinco entradas ordinarias, siete salidas, una entrada de referencia PROJECT, la emisión de un único recibo y el colateral declarado. Los valores y datums inline de las salidas coinciden con los del indexador. Los cinco presupuestos de ejecución del CBOR coinciden con los del indexador. El hash del script Plutus V3 y el SHA-256 del script aplicado coinciden con la línea base.

Los tres vectores de identidad se recalcularon con Blake2b-256:

| Vector | Hash |
|---|---|
| Orden | `6c6a753ba076f239cb015135ddd032cee2b86ce774b69e7be363ac3962a08f1f` |
| Recibo | `637bd0464c4ad96b985dd997d54d91b2fa8f3889a01b76a1c2ae25e02085a19e` |
| Contenido | `70df697886aa60ba4423efb98678681052b37445fd18f6dfa58e0c31472efacf` |

ORDER-005 conserva el identificador de la orden hipotética de 007C/008, pero el contenido económico cambia porque ahora hay dos líneas. Las evaluaciones anteriores no consumieron ni registraron dicha orden. No confundir identidad de orden con hash de contenido.

Registro de órdenes observado: sentinel → ORDER-001 → ORDER-005 → ORDER-003 → fin (orden por hash, no por nombre).
El ancla es el compromiso B, primero por clave canónica. A paga el recibo y la comisión.

## 3. Estado financiero

| Concepto (ADA) | Antes | Después |
|---|---:|---:|
| Aportado A | 20 | 20 |
| Desembolsado A | 15 | 16 |
| Disponible A | 5 | 4 |
| Aportado B | 10 | 10 |
| Desembolsado B | 0 | 2 |
| Disponible B | 10 | 8 |
| Total aportado | 30 | 30 |
| Total desembolsado | 15 | 18 |
| Reembolsado | 0 | 0 |
| Disponible | 15 | 12 |
| Depósitos técnicos | 55 | 60 |
| Custodia | 70 | 72 |
| Necesidad EQUIPMENT-008 pagada | 3/6 | 6/6 |
| Estados del protocolo | 11 | 12 |

Se conserva C = D + R + S por compromiso y agregado: 30 = 18 + 0 + 12.
El pago agregado de 3 ADA corresponde a 1 ADA de A y 2 ADA de B. La raíz permanece en lectura.
La custodia aumenta en 2 ADA porque se desembolsan 3 y se incorporan 5 de depósito técnico del recibo.

Conservación transaccional en lovelaces:

- Entradas de protocolo: 35.000.000.
- Entrada de A: 25.013.060.
- Total entradas: 60.013.060.
- Salidas de protocolo: 37.000.000.
- Pago: 3.000.000.
- Cambio de A: 18.927.783.
- Total salidas: 58.927.783.
- Comisión: 1.085.277.
- Colateral declarado: 1.627.916; UTxO de colateral de 10 ADA no es entrada ordinaria.
- A paga 6.085.277 lovelaces de su billetera externa: depósito + comisión. B conserva su billetera externa según el control del ejecutable.

## 4. Costos y comparación

| Métrica | 007B (1 línea) | 009B (2 líneas) | Variación |
|---|---:|---:|---:|
| Tamaño firmado (bytes reportados) | 13479 | 14103 | +4,63% |
| Comisión (lovelaces) | 961675 | 1085277 | +12,85% |
| Memoria | 2422860 | 3517227 | +45,17% |
| CPU | 1018285868 | 1476003098 | +44,95% |

Límites reportados: 16384 bytes, 16.500.000 memoria, 10.000.000.000 CPU.
Utilización: 86,08%, 21,32%, 14,76%. Margen de tamaño: 2281 bytes.

Comisión calculada: 155381 + 44×14103 + ceil(0,0577×3517227 + 0,0000721×1476003098) = 775913 + 309364 = 1085277. El tamaño firmado se toma del registro, no de un CBOR firmado disponible.
Comisiones acumuladas de operaciones del protocolo: 6,822077 ADA, excluyendo fondeo, transferencia basal y otras operaciones auxiliares.

| Propósito | Memoria | CPU |
|---|---:|---:|
| spend[0] | 190941 | 76967446 |
| spend[1] | 195135 | 79592923 |
| spend[2] | 199329 | 82218400 |
| spend[4] | 2762206 | 1170252425 |
| mint[0] | 169616 | 66971904 |

El ancla spend[4] concentra 79,29% de CPU y 78,53% de memoria. La comparación con 007B es descriptiva: cambian el número de participantes, líneas, contexto de transacción y firmantes. No permite estimar una pendiente asintótica aislada.

## 5. Latencia observada

| Etapa | ms |
|---|---:|
| parameterize | 94.116 |
| readProject | 24.773 |
| build | 722.154 |
| signA | 28.795 |
| signB | 26.468 |
| mergeWitnesses | 2.504 |
| submit | 53.994 |
| indexerObservationAfterSubmit | 1011.165 |
| submitToIndexerObservation | 1065.496 |


Tiempo entre inicio y fin de evidencia: 2227 ms. No equivale a finalización de consenso ni a latencia de interacción humana. Una muestra no permite estimar p95/p99.

## 6. Hallazgos y límites

- GrantFlow: el tamaño de script inline domina el espacio de la transacción (11223 bytes de CBOR aplicado, aproximadamente 79,6% del tamaño firmado reportado; no es una medición exacta del overhead marginal de reference scripts).
- La raíz PROJECT no se consume en liquidación, pero sí se consume en registro de compromiso. Las liquidaciones también pueden competir por compromisos, necesidades, predecesor del registro, entradas de pago y colateral. No se ha medido contención.
- El indexador vuelve a devolver `required_signers: null`, aunque el CBOR contiene los dos hashes. Parámetros 11.0 frente a bloque 12.0: discrepancia sin atribuir.
- No se dispone del CBOR firmado completo ni del nodo local: no se verifica independientemente el conjunto de firmas, el hash del CBOR firmado o la finalidad. Los controles de estados preservados y billetera B se respaldan en el registro del ejecutable, no en una nueva consulta directa.
- Fan-out RPC, costo SQL, índices, concurrencia, reintentos y percentiles quedan pendientes. Cinco entradas ordinarias, siete salidas, una referencia y cinco redeemers son cardinalidades de la transacción, no número de consultas.
- Quedan pendientes las pruebas negativas específicas de autorización multifinanciador, y los escenarios con múltiples necesidades. No usar fondos reales; no se ha implementado el cierre/reembolso.

## 7. Continuidad

No repetir 009B. Mantener la raíz `b86d5245...#0` y los sucesores de `45e44a91...` como referencia para 010A. Conservar JSON original y contrato sin modificaciones.
