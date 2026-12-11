# GF-CARDANO-012A — Resultados del barrido sintético

Fuente: `runs/saturation-aiken-20261211T125904Z.log`. SHA-256 `1ffb2e9b6e4cbbc5f5a4d9aa0ad4d989d5c4ac8ccb8aa3e1a44455d28ae2392b`. Seed 1765333518. La salida pegada y el log contienen JSON idéntico. 76/76 unit tests; 24 configuraciones dentro del límite, 2 rechazos esperados; 0 errores y advertencias.

## Método y límites

Se inspeccionó `project_saturation_test.ak` y `settlement_cases.ak`. `fixture_only` construye y comprueba cardinalidades; `anchor_only` construye y llama al spend del ancla; `all_handlers` construye y ejecuta mint y todos los spends del script en un solo programa de prueba. Restar el fixture de los otros tests es una diferencia de costos de harness, no una medición exacta, cota o suma de redeemers del ledger. El fixture usa montos constantes de 3 ADA, claves sintéticas, un destinatario, un único reference input y sin cambio. 011D usa otros montos, identidades, dos referencias, cambio, predecesor histórico y ejecuciones separadas. No se modifica el contrato. No hay evidencia de saturación real del ledger aún.

## Diferencias medidas

| Caso | Memoria Δ ancla | CPU Δ ancla | Memoria Δ todos | CPU Δ todos | Memoria / límite (%) | CPU / límite (%) |
|---|---:|---:|---:|---:|---:|---:|
| c03_n04_l04 | 7010259 | 2874921712 | 9597105 | 3845709261 | 58.16 | 38.46 |
| c03_n04_l06 | 7465405 | 3116748155 | 10614971 | 4253668328 | 64.33 | 42.54 |
| c03_n04_l08 | 7926575 | 3361935007 | 11638861 | 4664987804 | 70.54 | 46.65 |
| c03_n04_l10 | 8401389 | 3614327666 | 12676395 | 5083513087 | 76.83 | 50.84 |
| c03_n04_l12 | 8889847 | 3873926132 | 13727573 | 5509244177 | 83.20 | 55.09 |
| c04_n04_l04 | 8078358 | 3275047096 | 11024901 | 4391691670 | 66.82 | 43.92 |
| c04_n04_l08 | 9065046 | 3801400570 | 13277709 | 5291843548 | 80.47 | 52.92 |
| c04_n04_l12 | 10084514 | 4345364404 | 15563297 | 6209605786 | 94.32 | 62.10 |
| c04_n04_l16 | 11136762 | 4906938598 | 17881665 | 7144978384 | 108.37 | 71.45 |
| c05_n10_l10 | 21142231 | 8701265100 | 30196445 | 11979631173 | 183.01 | 119.80 |
| c05_n10_l12 | 21791681 | 9055600787 | 31971335 | 12666232108 | 193.77 | 126.66 |
| c05_n10_l14 | 22469483 | 9424671414 | 33774577 | 13367567983 | 204.69 | 133.68 |
| c05_n10_l16 | 23189813 | 9815844451 | 35620347 | 14091006268 | 215.88 | 140.91 |
| c10_n10_l10 | 30360396 | 12111743170 | 42649395 | 16687904788 | 258.48 | 166.88 |
| c10_n10_l12 | 31184446 | 12564025147 | 44950585 | 17576284903 | 272.43 | 175.76 |
| c10_n10_l14 | 32036848 | 13031042064 | 47280127 | 18479399958 | 286.55 | 184.79 |
| c10_n10_l16 | 32917602 | 13512793921 | 49638021 | 19397249953 | 300.84 | 193.97 |
| c01_n12_l12 | 19037649 | 8112672524 | 27836077 | 11198634116 | 168.70 | 111.99 |
| c12_n01_l12 | 16545175 | 6809399957 | 25343603 | 9895361549 | 153.60 | 98.95 |
| c12_n12_l12 | 40771982 | 16220437472 | 57544541 | 22446524206 | 348.75 | 224.47 |
| c01_n16_l16 | 29163069 | 12443724652 | 43286685 | 17347183450 | 262.34 | 173.47 |
| c16_n01_l16 | 24739539 | 10197511477 | 38863155 | 15100970275 | 235.53 | 151.01 |
| c16_n16_l16 | 66071514 | 26182519492 | 93865305 | 36453585610 | 568.88 | 364.54 |
| shape_011d_c03_n04_l09 | 8198092 | 3506150032 | 12191738 | 4892269141 | 73.89 | 48.92 |

Los límites de comparación son los observados en devnet: 16.500.000 memoria, 10.000.000.000 CPU. No son límites aplicados por Aiken en estas pruebas.

## Hallazgos

- 011D: diferencia sintética 12.191.738 memoria y 4.892.269.141 CPU; real 10.910.487 y 4.644.062.230. Desvíos +11,74% y +5,34%. No usar como factor universal.
- 3/4: el costo incremental crece al variar L de 4 a 12, sin demostrar por sí mismo complejidad asintótica; las aristas adicionales también cambian grado y montos.
- 4/4/12: 94,32% memoria como indicador; 4/4/16: 108,37%. Priorizar ambos para evaluación real; también 4/4/14 para localizar frontera.
- 5/10/10 ya supera ambos presupuestos comparativos, y 10/10/10 crece aún más con L constante. No equivale a rechazo real.
- 16 líneas: 4/4/16, 1/16/16, 16/1/16 y 16/16/16 difieren sustancialmente. La última alcanza 93.865.305 memoria y 36.453.585.610 CPU de diferencia (5,69x y 3,65x del límite).
- Los dos negativos 17 y 20 líneas pasan por rechazo; las trazas identifican la condición conjunta `first.commitment_ref == anchor && list.length(lines) <= max_lines`. El constructor usa la primera arista del compromiso cero y ancla cero en ambos casos, y L>16. Se atribuye a la rama del límite, no a agotamiento de memoria. No se cambió max_lines.

## Auditoría técnica y continuación

Arquitectura/contratos: se mantiene el ancla y las invariantes; 76 tests seleccionados, no corrida completa de regresión. Seguridad: no hay firma ni envío; las firmas de los fixtures son identidades sintéticas. Complejidad: hay interacción de C, N, L, distribución de grados y orden de entradas; no se ha demostrado una cota empírica asintótica. Fan-out de red, SQL, p95/p99 y concurrencia no medidos en Aiken. Preparar 5 compromisos activos y 10 necesidades nuevas para una evaluación de ledger sin envío, con referencias existentes y presupuesto sin modificaciones. 10/20 queda fuera de cap contractual; 10/10 requiere otra ampliación si aporta información tras el resultado 5/10.
