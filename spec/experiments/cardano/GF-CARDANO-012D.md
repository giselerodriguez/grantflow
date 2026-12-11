# GF-CARDANO-012D — Refinamiento de fronteras (R2)

**Fecha:** 2026-12-11. **Dictamen:** barrido local completado y auditado sobre evidencia archivada. Sin firma, envío ni faucet. No constituye aceptación por el ledger.

## Evidencia y reproducibilidad

- Archivo: `saturation-boundary-r2-2026-12-11T13-48-09-911Z.json`.
- SHA-256: `6089e88ae1b1698e093f2299fa6106a074c36dc578b5a0881b8f48e5f0c29472`.
- Baseline 012C: `f58299121cbff7c462ecef4f8d66cae94093e5f6c8d7b0c6ff09cabfdea74a2d`.
- 29 escenarios: 17 construibles y 12 `EXUNITS_EXCEEDED` en `TxBuilder.finish`, todos por memoria, ninguno por CPU.
- Verificación independiente de 249 serializaciones (longitud, SHA-256, campos CBOR), 87 hashes de vectores, 58 respuestas del evaluador, 17 hashes transaccionales y comisiones, datos de redeemers, referencias, entradas, estados, pagos, conservación y colateral. Ambas respuestas por caso coinciden; los 12 errores coinciden con sus presupuestos agregados. Los diez fingerprints antes/después coinciden con 012C. Cinco controles históricos reproducen definición, estado, presupuestos y todos los hashes de serialización.
- R1 se interrumpió por falso negativo del comparador; R2 conserva los controles y completa el barrido. No se alteró el contrato ni los límites.

## Fronteras observadas

| C/N | Último éxito observado (L) | Primer fracaso observado (L) |
|---|---:|---:|
| 1/variable (una línea por necesidad) | 8 | 9 |
| 4/4 | 16 | no probado por encima del límite contractual |
| 4/5 | 14 | 16 (15 pendiente) |
| 5/5 (cada una de tres distribuciones) | 10 | 11 |
| 5/6 | 6 | 7 |
| 3/6 | 12 | no observado |

Estas fronteras son específicas de las configuraciones, no máximos universales.

## Distribución de asignaciones

| Líneas | Equilibrada (memoria) | Por fila | Por columna |
|---|---:|---:|---:|
| 10 | 16217096 | 16277164 | 16146216 |
| 11 | 16711087 | 16784799 | 16579607 |
| 12 | 17218722 | 17320786 | 17032666 |

Con 11 líneas la distribución por columna supera el máximo por 79.607 unidades; la de fila por 284.799. La diferencia entre ambas es 205.192 unidades, con iguales C/N/L y valor total. La distribución influye en el costo, pero no cambia la clasificación de admisibilidad en estos nueve casos. No se ha aislado qué recorrido exacto produce esta diferencia.

## Rendimiento y limitaciones

- Duración 23,444 s; mediana de construcción 759,247 ms; evaluador acumulado 6.720,847 ms; 26 lecturas de alto nivel (23 consultas UTxO). Mayor serialización: 8.306 bytes.
- No se midieron costo SQL, p95/p99 homogéneos, concurrencia, finalidad ni capacidad de bloque. Parámetros informados 11.0 y bloque 12.0; registrar la discrepancia.
- El CSV adjunto conserva los presupuestos individuales del ancla y agregados, dimensiones, comisiones calculadas y tamaños. No confundir medición del evaluador con envío exitoso.

## Próxima etapa propuesta

Congelar la línea base con código, blueprint, lockfile, parámetros, escenarios, evidencia y auditor. Completar opcionalmente 4/5/15, pruebas de permutación y regresiones negativas. Optimizar individualmente recorridos redundantes manteniendo las invariantes; usar un proyecto experimental separado para la nueva identidad del script. Repetir escenarios económicamente equivalentes (no exigir mismos hashes entre contratos diferentes), medir la frontera y reportar también resultados negativos. Antes de afirmar novedad científica, hacer revisión bibliográfica y contrastar alternativas. Conservar la atomicidad, autorizaciones, identidad económica, protección contra replay y conservación de fondos; las pruebas de regresión no equivalen a demostración formal de equivalencia.
