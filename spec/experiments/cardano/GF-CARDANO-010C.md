# GF-CARDANO-010C — Límite de tamaño de la liquidación múltiple

**Fecha:** 2026-12-11. **Dictamen:** resultado experimental reproducido y atribuido al límite de tamaño del prototipo inline en MeshJS. No equivale a una liquidación validada por el ledger.

## 1. Alcance

Devnet local, magic 42, mismo contrato aplicado que 009B, sin modificar parámetros, dependencias ni contratos. R1 intentó construir ORDER-006 con tres financiadores, cuatro necesidades, nueve líneas y 18 ADA. R2 instrumentó la serialización sin alterar el límite. Ambas ejecuciones terminaron sin firma, envío ni evaluación Plutus observada. Los hashes de snapshots de proyecto y tres billeteras coinciden antes y después y entre R1/R2. La definición económica, los parámetros y el estado financiero esperado son idénticos entre ambas revisiones.

| Financiador | N009 | N010 | N011 | N012 | Total |
|---|---:|---:|---:|---:|---:|
| A | 1 | 2 | 0 | 1 | 4 |
| B | 2 | 0 | 3 | 3 | 8 |
| C | 0 | 2 | 2 | 2 | 6 |
| Total | 3 | 4 | 5 | 6 | 18 |

C es ancla canónica y pagador. Se mantiene una salida de pago por necesidad, aunque compartan destinatario.

## 2. Evidencia e integridad

- R1: `runs/multi-party-evaluation-2026-12-11T11-57-50-096Z.json`, SHA-256 `03398bbf5295ca71e00275675be77724b2cfad4ef3fa35421325c0938042e4b7`.
- R2: `runs/multi-party-evaluation-r2-2026-12-11T12-07-07-540Z.json`, SHA-256 `79a291802c5dcc880795e4e46c22189aa75b5f503e03ff1880d9878cc2dfdb8b`.
- CBOR capturado (índice 0): 16917 bytes, SHA-256 `058be1c16e92280f426101b4a7b0d080edce7d133022a70143f3887454369be2`.
- Hash Blake2b-256 del cuerpo provisional: `01cfeab7bb4f158cd299764702a699f4617304c2fa4ef7497e91b7f8665c2f1e`. No es una transacción enviada.
- 010B, SHA-256 `499065785c317997932296a5cf2e685cf20abb3c6f8bf98eb0dc31bb25c91086`, coincide con la referencia R2.
- 009B, SHA-256 `3c7efd65a574211fa993490df740ea874ad3d41ea03705cc70d95eb18de10a12`, coincide con la referencia R2.
- Contrato interno: 11220 bytes, mismo testigo CBOR que 009B. Hash de política Blake2b-224 de prefijo 03 y bytes internos: `7475cde65a1a2baff104c2e2222c236794b2d1d762c7fc32951d9c42`.

Se recalcularon los tres hashes de los vectores de identidad con Blake2b-256:
- Orden: `82f3f644b35be5e027e138031a3688070ffad5af87c8d0227b6fd90ab7dd854f`.
- Recibo: `cb8bf6e70ebc3edeab693fa32d7ecc932991f164591e41f6fd86fde56277c6bf`.
- Contenido: `f1f6521b89b209b8bbb86619f47e93c88f9ac8bcd76a710639fa3355493517af`.

Un decodificador CBOR independiente con offsets verificó las entradas, referencia PROJECT, colateral, conjunto de firmantes requeridos, los nueve estados esperados con sus activos/importes/datums, cuatro pagos con sus importes/datums y los redeemers de gasto contra la definición R2. No se verificaron firmas reales, pues no existen en este prototipo.

## 3. Atribución del error

`TX_TOO_LARGE`, details.size=16917, maxTxSize=16384, cause=parts. Exceso 533 bytes (3,253%). El fragmento de MeshJS 2.0.1 suministrado por la operadora muestra que balance() llama a assembleTxPrototype con placeholderWitnesses, serializa el prototipo y compara su longitud en bytes antes de llamar al evaluador. buildList suministra placeholderUnits antes del balanceo. Se capturó exactamente una serialización, de 16917 bytes. No se interpreta cause=parts más allá de la etiqueta observada, pues no se inspeccionó causeOfSize. No se alteró el límite.

## 4. Descomposición exacta

| Componente (bytes) | 009B | 010C-R2 | Delta |
|---|---:|---:|---:|
| Cuerpo | 2156 | 4028 | 1872 |
| Campo de testigo Plutus V3 | 11228 | 11228 | 0 |
| Campo redeemers | 508 | 1349 | 841 |
| Testigos de clave y envoltura | 211 | 312 | 101 |
| Total | 14103 | 16917 | 2814 |

009B: cuerpo y campos medidos en CBOR unsigned (13896 B), diferencia con signedBytes=207 B; 211 B incluye esa diferencia y cuatro bytes de envoltura. No se dispone del CBOR firmado. R2: todos los campos medidos sobre el mismo prototipo, con tres testigos de clave ficticios de 308 B incluidos sus encabezados. Envolturas 4 B. El 96,41% del crecimiento corresponde a cuerpo y redeemers.

Cuerpo R2: entradas 329; salidas 3348; fee 2; mint 68; script data hash 35; collateral inputs 41; required signers 95; collateral return 66; total collateral 2; reference inputs 41; encabezado 1. Salidas: nueve estados 2449, cuatro pagos 832, cambio 65, encabezados de campo/lista 2. Redeemers: ancla 883 B, ocho referencias (siete seguidores spend y un mint) de 58 B cada una, encabezados de campo/mapa 2 B.

## 5. Presupuestos provisionales y cota de reducción

Nueve redeemers con 1833333 memoria y 1111111111 CPU cada uno: sumas 16499997 y 9999999999. No son mediciones de ejecución. Ambos enteros ocupan 5 bytes cada uno. Aun reduciendo cada uno al mínimo de 1 byte, se ahorran como máximo 72 B: 16845 B, todavía 461 sobre el límite. Fee y total collateral son cero y no pueden reducir su representación. Incluso permitiendo 8 B adicionales de ahorro en las dos cantidades variables de cambio y devolución de colateral, la cota conservadora es 16837 B (453 sobre el límite). Cota condicionada a mantener el resto de la estructura, participantes, outputs, firmas y script; no es un límite universal de la operación económica. No se necesita alterar el límite ni completar la evaluación para establecer esta insuficiencia de espacio.

## 6. Estado económico

Actual (no mutado): aportado 50, desembolsado 18, disponible 32, reembolsado 0, depósito técnico 105, custodia 137 ADA. Candidato: desembolsado 36, disponible 14, depósito técnico 110, custodia 124 ADA. A y B quedarían con 0; C con 14. Los nueve sucesores custodian 59 ADA (29+30), cuatro pagos suman 18 ADA y cambio provisional 26,013664 ADA. Total outputs 103,013664 ADA con fee 0: entradas financieras 32 ADA y ocho depósitos de 5 ADA más financiación externa 31,013664 ADA. Colateral independiente no incluido en conservación normal. Sin efectos económicos reales ni comisión incurrida por R1/R2.

## 7. Complejidad y capas

En `settlement.ak` y `settlement_participants.ak` de la fuente base:
- P=7 participantes financieros, L=9 líneas, S=14 salidas normales. authenticate_participant realiza P*L=63 iteraciones de foldl, con dos comparaciones de referencia por línea. economic_line realiza 2*L=18 búsquedas lineales (peor caso O(LP)).
- debit y credit recorren las salidas con list.filter: tres débitos, cuatro créditos con dos filtros cada uno, 11 recorridos y 154 visitas a outputs si se alcanza toda esta sección (O(PS)); se excluyen comprobaciones del recibo y otros recorridos.
- validate_participant, seguidores y mint buscan redeemers y/o ancla; el costo total puede crecer con los participantes. El batch global se ejecuta una vez por diseño; no se infiere linealidad global.
- Son conteos estructurales del camino exitoso previsto, no contadores ejecutados por Plutus. Fan-out off-chain no medido, costo SQL no observable desde estos datos, p95/p99 y concurrencia no medidos. Consumo de entradas compartidas (compromisos, necesidades, predecesor de órdenes y billetera pagadora) determina posibles conflictos, no la raíz de solo lectura por sí sola.

## 8. Siguiente comparación (011)

Conservar ORDER-006, sus nueve líneas, firmantes, estado financiero y contrato. Publicar una referencia al script en salida auxiliar separada, comprobar su hash y disponibilidad. Medir costo de publicación, mínimo de UTxO, custodia auxiliar, costo de recuperación, comisión de referencia, tamaño, CPU/memoria por redeemer, duración y consultas off-chain. Repetir la construcción sin firma/envío de liquidación antes de decidir el envío. No cambiar el límite de 16384 B ni fraccionar la orden para aparentar éxito.

Proyección estática de tamaño: 16917 - 11228 + 36 = 5725 B, suponiendo una referencia adicional de 36 B y resto constante. No es una medición. Precio base reportado de referencia 15 lovelace/B: 168300 lovelace para 11220 B, si aplica una sola vez y en el primer tramo. Ahorro bruto de tamaño aproximado 492448 lovelace; neto parcial 324148 lovelace bajo esas hipótesis, sin costos de publicación ni cambios de ejecución. Comprobar tarifas efectivas, no concluir rentabilidad aún. La salida que aloja el script exige capital adicional: 11220*4310=48358200 lovelace solamente para los bytes internos, sin estructura de salida. La billetera C tiene 31,013664 ADA de cambio y 10 ADA de colateral; no alcanza por sí sola para publicar esa referencia con esos parámetros. Usar financiación auxiliar de prueba explícita, fuera de capital comprometido; no tocar el estado económico del proyecto para financiar infraestructura.

## 9. Limitaciones y cierre

R1/R2 demuestran rechazo del prototipo por el límite del constructor compatible con los parámetros observados, no rechazo del nodo ni imposibilidad lógica de GrantFlow. R2 serializó en 9,063 ms y construcción fallida 100,071 ms (R1 85,301 ms); no son latencia de liquidación ni benchmarks estadísticos. Sin evaluación Plutus no existe costo CPU/mem real de ORDER-006. Persiste diferencia entre versión de parámetros 11.0 y bloque inicial 12.0. No se verificó directamente el nodo ni la finalidad. El status de máquina permanece `build_failed_pending_attribution`; este informe aporta la atribución posterior sin modificar evidencia original.

Cierre experimental de 010C: límite de tamaño reproducido, con análisis byte a byte; liquidación múltiple pendiente de 011. El próximo commit debe incluir evidencia R1/R2, scripts y planes revisados, sin configuración local ni lockfile no revisado.
