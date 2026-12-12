# GF-FIX-002F4C — Comparación nominal modular (laboratorio)

**Estado vigente:** 39/39 pruebas y evaluación comparativa Mesh 2.0.1 sintética aprobadas según salida local aportada por la operadora. Véase [cierre F5](GF-FIX-002F5.md) y [registro textual](runs/GF-FIX-002F4C-local.txt). No autoriza despliegue, registro ni custodia.

## Evidencia anterior aportada por la operadora

Preprod epoch 331; blueprint SHA-256 `3492bbdb75ccef9deb04b3251c1a9aab18f7e40576178ab08189c691428727f1`. El laboratorio FIX-002F4B produjo los siguientes resultados sintéticos (lovelace, bytes):

| Operación | Sin firmar | Cota firmada estimada | Margen | Depósito | Fee |
|---|---:|---:|---:|---:|---:|
| Publicación Core | 14633 | 14759 | 1625 | 63365620 | 803897 |
| Publicación Specialist | 11232 | 11358 | 5026 | 48707310 | 654253 |
| Registro Conway | 11372 | 11498 | 4886 | 2000000 | 661759 |

Core hash `760ce6240837bfb8b28db437f0230bda5f860481072f58b6c9d16164`; specialist hash `e91475002e35a8378c800736f9b3e083dcc67a9227c47b1745fdfad4`. Hashes de transacción sintética respectivamente `2b6a47853591fa0c941aa06e385c8016543754538b527b9209e998e9303b9aa0`, `4cd34f18380ca582d6f367774ca1cad4f907cd7685ea03ddf80be7b42a1b8ef4`, `08b4f34752d70aad05e6f7a4c3ecce237f22fb81b072e4a7ef3f501b6e2e5477`. Registro mem 17113, steps 4961499; colateral declarado 992639. Depósitos de referencia 112072930, registro 2000000, fees 2119909; dos lecturas REST y una llamada de contexto Mesh. Ninguna firma ni envío. No es evidencia de fase 1, publicación ni registro efectivo. La política de titularidad/disponibilidad/recuperación permanece abierta.

## Contrato del experimento

Se reutiliza la composición financiera nominal de FIX-002E2. `prepareLinkedSettlement` sigue derivando su contexto del blueprint; se extrae `composeLinkedSettlement` para reutilización interna experimental con un contexto derivado por el laboratorio, no suministrado por un usuario externo. `probeContext` sólo admite los parámetros fijos de la fixture, el SHA del blueprint leído y los scripts preparados por `modularScripts`. No es una API de autenticación de snapshots o de scripts arbitrarios; no debe exponerse a entradas externas. `prepareModularProbe` añade una referencia distinta y un único `withdrawal.plutus`, cantidad 0, credencial de script del especialista fijado, redeemer `SettlementForward(policy,anchor,agreement_hash)`. No se cambia Aiken ni el ABI. Se conserva el laboratorio histórico como evidencia ejecutable; el auditor nuevo deriva de aquel y añade comprobaciones de delegación, colateral y testigos. No se introduce un cuarto núcleo.

Los dos escenarios se reconstruyen con su identidad propia: mismos 70+60 ADA, mismo acuerdo de 130 ADA, necesidades 100 y 30 ADA, depósitos 5 ADA por estado y recibo, mismo pagador y financiador, mismos refs de participantes (inventados). Los hashes de contenido difieren necesariamente por política. Las líneas, cantidades, firmas y orden lógico coinciden. Se construyen dos transacciones independientes con un solo contexto de parámetros y dos GET explícitos; no se hacen consultas por participante. No se comparan dos muestras tomadas bajo parámetros diferentes. Los tiempos de una construcción no constituyen p95/p99.

## Auditoría

El CBOR debe contener exactamente seis spends de script, input de fondeo, dos referencias de lectura en el original y tres en el modular (raíz y códigos), colateral, firmas requeridas, emisión del recibo, nueve salidas explícitas y cambio; en el modular una retirada cero de la credencial de script y ocho redeemers (6 spend, 1 mint, 1 withdraw); el original siete. No se aceptan certificados, testigos vkey, código inline, referencias extra, cambio o valores alterados. Se verifican los datums, hash del cuerpo, índices, ExUnits positivos y totales, colateral y retorno, cota de tamaño firmado y cota lineal inferior de fee. Se comprueba minCoin de las salidas explícitas con Mesh. La comisión impresa es la del constructor, no una verificación independiente completa de tarifas de referencia ni un costo definitivo del ledger. El máximo observado era 16384 bytes, memoria 17500000 y pasos 10000000000 (se usan los parámetros leídos en cada ejecución).

Las 39 pruebas nuevas usan dobles y estructuras CBOR decodificadas fabricadas; no prueban la serialización real de Mesh. Regresiones ejecutadas individualmente con Node 22.16.0: 46 + 15 + 29 + 3 + 42 + 60 + 33 + 30 + 39 = 297/297 aprobadas. API de retiro cero y registro consultada en https://meshjs.dev/apis/txbuilder/migration/staking y https://github.com/cardano-foundation/cardano-dev-skills/blob/main/skills/build-transaction/SKILL.md; la forma de referencia concreta quedó comprobada en la ejecución sintética local archivada en F5. No se relajarán controles si el SDK omite el retiro cero o el script referenciado.

## Reproducción local

```bash
cd off-chain
node --test --test-reporter=spec experiments/tests/modular-settlement-check.test.mjs
BLUEPRINT_SHA=$(sha256sum ../on-chain/plutus.json | cut -d' ' -f1)
node experiments/modular-settlement-check.mjs ../on-chain/plutus.json "$BLUEPRINT_SHA"
```

El laboratorio imprime `PASS COMPOSICION`, `PARAMETROS`, `PASS original`, `PASS modular`, `COMPARACION` y `LECTURAS`. Si falla la variante modular, la evidencia original queda visible. El registro y saldo cero de la credencial, existencia de referencias y fase 1 del ledger siguen sin verificarse; tampoco están medidas las órdenes máximas, latencia de servicio o concurrencia real. No se firman ni transmiten transacciones. El margen de publicación Core de 1625 B requiere seguimiento; no se añaden funcionalidades a él en esta entrega.
