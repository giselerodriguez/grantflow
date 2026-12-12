# GF-FIX-003F3C4B — Frontera experimental de liquidación dual

**Estado:** cinco fronteras experimentales caracterizadas. 13 escenarios: 8 aceptados y 5 rechazados por memoria. No desplegar.

## Punto de partida

C4A informó 3/3 escenarios sintéticos PASS sobre `dual-lean`, blueprint SHA-256 `37236b00160a2f4de1acc9d23f4b53a01bee5cc4e6409a051d6f125b3067f3ff`. Ver `GF-FIX-003F3C4A.md` y su resumen local. Memoria registrada: 6.531.113, 7.822.008 y 9.178.244 unidades. CPU: 2.700.190.229, 3.305.234.978 y 3.924.838.052 pasos. Tamaño firmado estimado: 5.202, 5.986 y 6.866 B. Estos resultados no acreditan fase 1. Los 23 B de margen sintético de registro del especialista C3D siguen siendo críticos.

## Hipótesis y diseño

El presupuesto acumulado puede limitar antes que el tamaño de la transacción. Se amplía el laboratorio existente sin modificar Aiken, ABI, parámetros de red, auditor CBOR ni composición productiva. Los tres fixtures C4A permanecen idénticos, incluidos sus hashes bajo el doble SHA-256 (comparación completa contra el archivo anterior). Se agrega una línea `SHAPE` al driver para identificar las dimensiones.

N designa el número de líneas, entero canónico de 1 a 16. La cota 16 es la provisional del modelo, NO una capacidad del ledger. No se parte una orden ni se ajusta un límite para obtener PASS.

| Familia | Compromisos | Acuerdos | Necesidades | Destinatarios | Modo | Firmantes | Spend |
|---|---:|---:|---:|---:|---|---:|---:|
| shared-N | N | 1 | 1 | 1 | parcial | 3 | N+3 |
| independent-N | N | N | 1 | 1 | parcial | N+2 | 2N+2 |
| full-N | N | N | 1 | 1 | íntegro | N+2 | 2N+2 |
| distributed-N | 1 | 1 | N | 1 | parcial | 3 | N+3 |
| recipients-N | 1 | 1 | N | N | parcial | 3 | N+3 |

En cada caso hay un Mint y un Withdraw. Spend incluye el registro. Las líneas son canónicas por compromiso y necesidad. Se usan referencias sintéticas disjuntas de raíz, registro, estados financieros, semillas, pagador, colateral y scripts. Se mantiene un solo predecesor centinela y una sola emisión de recibo. Las necesidades y autorizaciones se materializan con identidades distintas; el presupuesto del acuerdo compartido no se multiplica por compromiso.

Cada línea desembolsa 10 ADA, reconoce 70.000.000 cuantos (Q=10, p=7, q=10, k=7). Capital inicial fijo de 170 ADA por compromiso en C4B, suficiente para una fuente con 16 líneas de 10 ADA. Depósito ficticio de 10 ADA por estado/recibo, pagador 500 ADA y colateral 100 ADA, iguales a C4A. El capital inicial de C4A era 20 ADA: sus tres resultados no son puntos estrictamente idénticos de una curva C4B. Se usan nuevos rangos de referencias para evitar colisiones. Todos los casos siguen teniendo estados y fondos ficticios. La ventana histórica y el perfil se conservan.

Comparaciones: `shared-N` vs `independent-N` combina el costo de acuerdos y firmantes independientes; `independent-N` vs `full-N` mantiene la topología y varía el modo; `distributed-N` vs `recipients-N` mantiene estados y firmantes y varía destinatarios/pagos. `shared-N` vs `distributed-N` cambia la distribución de estados y relaciones de acuerdo. En ninguna de estas familias se aísla el número de líneas manteniendo constantes todos los estados y montos. Eso y las inserciones históricas no centinela requieren otro experimento. No afirmar causalidad aislada donde hay factores acoplados.

## Protocolo de medición

Ejecutar un escenario por comando, preservar salida íntegra incluso ante FAIL; no ejecutar automáticamente los 80 escenarios Mesh. Empezar con `shared-3`; posteriormente continuar por pasos consecutivos de N (incluyendo N=1 y 2 de C4B si se necesita certificar el primer rechazo de la familia desde su origen). No asumir monotonía, no inferir que todos los mayores fallan a partir de uno. Medir cada familia por separado y registrar último PASS y primer FAIL observados en el tramo probado, sin extrapolación. Si N=16 pasa, sólo se acredita la cota provisional probada. Registrar parámetros y SHA de blueprint en cada ejecución; si cambian, no combinar como una misma serie. Los cost models Mesh no se comparan independientemente con REST: limitación heredada.

```bash
cd off-chain
node --test --test-reporter=spec experiments/tests/dual-vertical-saturation.test.mjs
BLUEPRINT_SHA=$(sha256sum ../blueprint/plutus.json | cut -d' ' -f1)
node experiments/dual-vertical-check.mjs ../blueprint/plutus.json "$BLUEPRINT_SHA" shared-3
```

No recompilar si se conserva el blueprint C3D. El driver imprime `PARAMETROS`, `SHAPE`, `FIXTURE`, `PRESUPUESTO` (si disponible), resultado y `LECTURAS`. Si falla en fixture/min ADA, es un bloqueo de fixture/admisión, no evidencia de saturación de ExUnits. Si falla en build/evaluate sin presupuesto, registrar rechazo sin medición y causa textual; no atribuirlo automáticamente a CPU/memoria. Si el auditor informa presupuesto y luego rechaza por los límites, registrar exceso medido; si hay fallo de integridad, clasificar como tal. Un PASS exige auditoría CBOR y presupuestos dentro de límites observados. Los tamaños firmados son estimados, fees y presupuestos pueden contener márgenes del SDK. Las latencias puntuales no son percentiles. No firma, envío, consultas de UTxO ni fase 1.

## Auditoría y evidencia de autoría

85 pruebas del nuevo archivo: 80 fixtures/planes (5 x 16), tres hashes de regresión C4A, rechazo estricto de nombres y comparación de pares. 15 pruebas previas C4A pasaron sobre el candidato final. Node 22.16.0. Dobles SHA-256 y Mesh: no acreditan criptografía de producción, min ADA real ni ejecución Plutus. El auditor CBOR permanece sin cambios. La composición económica se invoca una sola vez por fixture, las búsquedas por estado se mantienen acotadas a N<=16; no es una propuesta de constructor general. Dos lecturas REST explícitas y una llamada Mesh chain() por ejecución, no necesariamente una sola petición HTTP interna. SQL no aplica. No se agregan recursos compartidos; la contención de estados y del predecesor no queda medida. Latencia p95/p99 pendiente. Aiken, Mesh y Noble Hashes no instalados en autoría. Se integra el nuevo archivo de pruebas en Justfile.

Referencia técnica: [Cardano dev skills, build-transaction](https://github.com/cardano-foundation/cardano-dev-skills/blob/main/skills/build-transaction/SKILL.md). Se preserva Preprod y el builder offline ya evaluado en C4A, no se introducen nuevas llamadas SDK.


## Resultados experimentales locales

| Familia | Mayor PASS observado | Menor rechazo observado |
|---|---:|---:|
| Shared | 8 | 9 |
| Independent | 4 | 5 |
| Full | 4 | 5 |
| Distributed | 6 | 7 |
| Recipients | 5 | 6 |

Los cinco rechazos corresponden a EXUNITS_EXCEEDED por memoria.
Se conservan los presupuestos acumulados informados por Mesh.
Los rechazos no proporcionaron CBOR final ni desglose por redeemer.

### Hallazgos

1. La validez economica no garantiza ejecutabilidad transaccional.
2. La cantidad de estados financieros no explica por si sola el costo.
3. FULL_REQUIRED agrega menos del 0,5 % de memoria en los pares medidos.
4. Recipients-6 requiere aproximadamente 7 % mas de memoria que Distributed-6.
5. Withdraw concentra aproximadamente 63,29 % de la memoria de Distributed-6.

La siguiente auditoria debe estudiar los recorridos repetidos de estados,
limites por necesidad, autorizaciones, sucesores y pagos.

No se establecen limites universales ni operativos.
No se presupone monotonia en los escenarios no medidos.
Persisten pendientes las inserciones historicas no centinela,
la variacion de lineas con estados constantes, concurrencia y p95/p99.

Evidencia consolidada:
`runs/GF-FIX-003F3C4B-local-summary.json`.

Se preservan los 13 logs originales y sus SHA-256.
Sin modificaciones on-chain, firma, envio ni fase 1.
