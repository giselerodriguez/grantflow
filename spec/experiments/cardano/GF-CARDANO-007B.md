# GF-CARDANO-007B — Segunda liquidación y preparación del replay semántico

**Resultado:** `observed_and_checked` (13/13 controles reportados; consistencia documental recalculada independientemente). **Baseline:** 04-F. No demuestra todavía rechazo de replay ni seguridad integral.

## 1. Identificación y cadena de evidencia

- Ejecución: 2026-12-11 02:44:15.008–02:44:16.849 UTC (10-12-2026, 23:44 ART).
- Transacción `aa147a77af5eebda4fdf9f3686986896f2f9553b2aac788988be810910ca7e2f`; bloque 3560, slot 5351, `invalid: false` en indexador. Las entradas y salidas de ambos endpoints indexados son iguales.
- Evidencia: `runs/replay-first-payment-2026-12-11T02-44-14-996Z.json`; SHA-256 `fc3bf204d0f30536b2c149ae297be5affab81a4d442c509f2fe7d5af2731c69a`.
- Devnet privado magic 42, slot 1 s, época 600 slots; inline witness, Plutus V3. El mismo opener es financiador y pagador técnico; destinatario independiente.
- Policy ID `7475cde65a1a2baff104c2e2222c236794b2d1d762c7fc32951d9c42`; dirección `addr_test1wp68tn0xtgdzhtl3qnpwyg3vydnefvk36a3v0lpjj5wecssn0dea4`.

| Artefacto | SHA-256 recalculado |
|---|---|
| Parámetros guardados | `bd543207ceaaba5a772e685354cea7feacd115a72d3656b3a113f90192cc15be` |
| Blueprint | `81f7eedbeb58312aed7d36268a3a28e3ee6e75bf889716aca36549a5db23bcd4` |
| Apertura exitosa | `a8666168f7f94d374ff6a4c166a611cd988a6f4ff36e62878733b0463457059a` |
| Compromiso | `d379baa66d0fdaf82a1bcb9f1173b4c34e0b1ffbf6d0411510bec0cec26a303d` |
| Primera necesidad | `42ccb30dd1cc6cc5e9319d62ddd78bcac34d048be8866343c7c09b3b842312bf` |
| Liquidación 006 | `cab87c6e009b410b23f9b62968cf3de208d7d52ff370371d5c6a3eb4282ed6d6` |
| Preparación 007A | `03c2388597e2dba6a456270485f13f5ad1d9eba77329808f432b5d4b1ff1416d` |

Los hashes coinciden con las referencias de 007A/007B y las dependencias históricas presentes. Los parámetros comparados coinciden con los guardados. El blueprint financiero contiene 11.103 B: su hash de script Blake2b-224 sobre prefijo Plutus V3 (03) y bytes compilados es `ccd3d11e16cb133f2abf0b662fd6ebc81532b7eb5cfb35fd2f0a086c`, recalculado. El script aplicado de 11.223 B y SHA-256 `ebd96932a65238a639bbd8b2f59dc02cfe4b9343e252809c38176dc4a4f5d166` coincide declarativamente con apertura y 007A; no se reparametrizó independientemente con MeshJS. El SHA-256 firmado declarado es `8b2ef0545acb646a97222315b68777d5c3a47f92cea235b4c453a8caa3f34b71`; no se recibió CBOR completo de la transacción para verificarlo ni recalcular txHash o firmas. La discrepancia de versión de protocolo 11.0 (parámetros) y 12.0 (cabecera) sigue sin resolver.

## 2. Transiciones verificadas

Prefijos de hashes: A = `afd07de3b48ff2ece81429674742ff9ff621650727f94c4a9b9d66b029ad4b24` (007A), B = `aa147a77af5eebda4fdf9f3686986896f2f9553b2aac788988be810910ca7e2f` (007B), S = `d7bd96b00781f29ff8f87a0b332e80283ced288ae240511c35a308e187806fc3` (006), C = `7ec25b44c790977cf73d5a33f171b54a992112cf52790a20b539aa81f0b09663` (004), N = `a197c99774f2110226affad98f4d6c40f6cf7309eea72bb086b0dca3a4302a5b` (005).

| Rol | Entrada | Salida | Cambio |
|---|---|---|---|
| PROJECT | C#0 (referencia) | — | no consumido |
| COMMITMENT | S#0 | B#0 | saldo 8→5 ADA; desembolsado 12→15 |
| NEED EQUIPMENT-008 | A#2 | B#1 | pagado 0→3 ADA |
| Recibo ORDER-001 | S#3 | B#2 | enlaza ORDER-003, conserva hash histórico |
| Recibo ORDER-003 | — | B#3 | nuevo NFT, depósito 5 ADA |
| Pago | — | B#4 | 3 ADA, tag exacto, dirección enterprise del destinatario |
| Financiación externa y cambio | A#3 | B#5 | 30,974735→25,013060 ADA |

REGISTRY A#0, REGISTRY_NODE A#1, ORDERS S#2, necesidad previa S#1 y nodo previo N#1 no se consumen. Comparación de inputs con outputs históricos: coincidencia exacta. Reconstrucción independiente de datums CBOR de inputs, outputs y raíz a partir de `inline_datum_json`: coincidencia byte a byte. Valores, tokens y datums de los cuatro sucesores y etiqueta del pago contrastados con la transición esperada. Diferencia de multiconjuntos de tokens nativos de entradas y salidas: exactamente +1 recibo ORDER-003 bajo la política del proyecto (no sustituye inspección del campo mint del CBOR completo).

## 3. Identidades y contenido

Namespace `GRANTFLOW-DEVNET`, referencia `ORDER-003`. Se reconstruyó CBOR a partir de las definiciones `order_identity.ak`, `order_registry.ak` y los datums auténticos históricos, no solo a partir de los vectores del JSON. Blake2b-256 de longitud 32 bytes, no Blake2b-512 truncado.

| Vector | Hash recalculado |
|---|---|
| Orden | `ec4866edfaecec85fcfb8266ac0a8e93aa3933eb3b381e26e98410bb817e94cc` |
| Recibo | `b800e94ff05fa6ec1cfbe70b9a13eedb2e549f52b300501b3593670526663ef4` |
| Contenido | `22a873583d8c4dd93dc18ab57ea44f0a8cd6024fb28133432909784b689691d2` |

Los tres CBOR y hashes coinciden con los vectores declarados. La proyección económica incluye compromiso, obligación, importe, financiador, hash del acuerdo de compromiso, categoría, destinatario, evidencia y aprobado; ámbito de proyecto, acuerdo de proyecto, ADA e ID de orden. No incluye UTxOs ni saldos mutables. ORDER-001 mantiene hash histórico `e487f3c1a89858f166e51ac34d558d9afc5bfab3326dde9be3dd5bad0b960451` e ID `383688a6a9717d93ec5d540b981d1c6263a30bade11a009a72a43e72f515c720`.

## 4. Invariantes y custodia

| Variable (ADA) | 007A | 007B |
|---|---:|---:|
| Aportado | 20 | 20 |
| Desembolsado | 12 | 15 |
| Reembolsado | 0 | 0 |
| Saldo | 8 | 5 |
| EQUIPMENT-008 aprobado | 6 | 6 |
| Pagado | 0 | 3 |
| Pendiente | 6 | 3 |
| Depósitos técnicos | 45 | 50 |
| Custodia esperada | 53 | 55 |

C = D + R + S = 15 + 0 + 5 = 20; 0 ≤ P = 3 ≤ L = 6. Los diez estados esperados se reconstruyen de las referencias históricas no consumidas y los sucesores, con 55 ADA en total. No es una nueva consulta de UTxOs vivos. El incremento de 2 ADA en custodia corresponde a 5 ADA de nuevo depósito menos 3 ADA de principal pagado. No confundir depósito con comisión.

Entradas normales: 5 + 30,974735 + 13 + 5 = 53,974735 ADA. Salidas normales: 10 + 5 + 5 + 5 + 3 + 25,013060 = 53,013060 ADA. Diferencia 0,961675 ADA. Colateral declarado 1.442.513 lovelace = ceil(961675 × 1,5). UTxO de 10 ADA, retorno condicional 8.557.487 lovelace, no es salida normal ni se consume en esta transacción válida.

## 5. Presupuestos y comisión

| Ejecución (índice de redeemer) | CPU | Memoria |
|---|---:|---:|
| Spend necesidad (0) | 60.405.645 | 156.103 |
| Spend compromiso/ancla (2) | 839.188.044 | 1.963.294 |
| Spend registro (3) | 68.282.076 | 168.685 |
| Mint (0) | 50.410.103 | 134.778 |
| Total | 1.018.285.868 | 2.422.860 |

Coincide con el builder. Ancla 82,41 % CPU; 81,03 % memoria. Presupuestos declarados/indexados, no medición independiente del consumo efectivo. Fee recalculada: 155381 + 44 × 13479 + ceil(2422860 × 0,0577 + 1018285868 × 0,0000721) = 748457 + 213218 = 961675 lovelace. Coincide con builder, indexador y conservación.

| Métrica | 006 | 007B | Diferencia relativa |
|---|---:|---:|---:|
| Tamaño firmado (B) | 13.382 | 13.479 | +0,72 % |
| Comisión (lovelace) | 950.302 | 961.675 | +1,20 % |
| CPU declarada | 969.009.247 | 1.018.285.868 | +5,09 % |
| Memoria declarada | 2.361.300 | 2.422.860 | +2,61 % |
| Build (ms) | 578,740 | 617,412 | — |

Tamaño firmado 82,27 % de 16.384 B, margen 2.905 B; CPU 10,18 %; memoria 14,68 %. Tamaño sin firmar declarado 13.373 B. Comisión acumulada de apertura, compromiso, dos necesidades y dos liquidaciones: 4,986940 ADA, excluyendo transferencia basal y faucet. La comisión de esta operación equivale al 32,06 % del pequeño pago de prueba; no es una tarifa porcentual del protocolo. No atribuir diferencias de coste a una sola variable: cambian referencias, valores y estructura del predecesor.

## 6. Latencias (ms)

| Etapa | Tiempo |
|---|---:|
| Parametrización | 83,091 |
| Lectura del proyecto | 15,979 |
| Construcción | 617,412 |
| Firma | 17,659 |
| Envío | 16,919 |
| Observación indexador después de envío | 1.011,058 |
| Inicio envío → observación | 1.028,416 |

Ventana total por timestamps: 1.841 ms; las etapas instrumentadas no cubren toda la ejecución. Sondeo de indexador ≈1 s; no mide finalidad ni confirma desempeño público. No calcular p95/p99 a partir de estas muestras.

## 7. Auditoría y límites

- Arquitectura/contratos: SP realiza transición 1×1 bajo perfil limitado de categoría y firma de financiador. AE/GM no ejecutados. SP-I02/I03/I08/I10 tienen evidencia favorable en este caso; SP-I06 pendiente del control diferencial de 007C; SP-I04/I05 no quedan completamente demostradas por autorización transaccional y categoría.
- Seguridad: revisión de integridad documental, no inspección independiente del nodo, firmas ni CBOR íntegro. El indexador reporta `required_signers: null`; el builder especifica `guard.pubKey` y el contrato exige `extra_signatories`, pero no se puede cotejar por separado el campo del cuerpo firmado con esta evidencia.
- Fan-out: cuatro ejecuciones de scripts (3 spend + 1 mint), una raíz de referencia, cuatro inputs normales y seis outputs. No mide cantidad de consultas internas MeshJS, ni costo SQL; lectura experimental de todos los UTxOs de la dirección crece con el historial y no debe convertirse en patrón de producción.
- Concurrencia: raíz no escrita, pero compromiso, necesidad y predecesor consumidos son puntos de conflicto. Una inserción en el mismo intervalo de órdenes serializa por el predecesor. No hay ensayo concurrente aún.
- Complejidad: comprobación local de intervalo sin recorrer historial on-chain; resolución del predecesor off-chain requiere estrategia propia. El recibo añade un estado por orden (crecimiento lineal de almacenamiento y depósitos). Tamaño inline es el recurso más cercano al límite en esta muestra, sin inferir límite de lote.
- Persisten falta de cierre/devolución y recuperación de depósitos, mínimo ADA real, conformidad integral de serialización, firma semántica persistente, cofinanciación real y evaluación de reference scripts. Fondos de prueba exclusivamente. No recompilar ni modificar baseline para 007C.

## 8. Próxima etapa

007C: mismo estado financiero vigente (5 ADA de saldo, 3 ADA pendientes). Consumir los mismos sucesores y el predecesor ORDER-001 actualizado, comparar ORDER-003 duplicada con ORDER-005 nueva en el intervalo (ORDER-001, ORDER-003). No firmar ni enviar; conservar respuesta de evaluación y verificar estado sin cambios. Ver diseño `GF-CARDANO-007C-plan.md`.
