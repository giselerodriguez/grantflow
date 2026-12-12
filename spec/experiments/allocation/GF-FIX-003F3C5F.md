# GF-FIX-003F3C5F — Agrupación de pagos por rachas en Mint

**Estado:** EXPERIMENT_COMPLETED_NOT_SELECTED. Base experimental seleccionada: dual-budget-paired (C5E). No desplegar.

Base C5E `dual-budget-paired`, HEAD informado `cb417303d4486165ef8a53562f6b63121a8cac89`. Perfil `dual-budget-payment-runs`. Core experimental nuevo `project_dual_runs_probe`, especialista idéntico `settlement_dual_paired_probe`. Reutilizar el especialista NO permite reutilizar estados entre políticas: Core cambia y cada orden, activo y recibo sigue ligado a su política exacta. No modificar ABI, AE, GM, composición económica, custodia, firmas, hash, registro, exactitud de pagos ni Spend. Contrato obligatorio Mint + Withdraw + Spend de C3C/C5E intacto.

## Hipótesis

`batch_nominal_payments` inserta cada línea en la lista ordenada de pagos, reconstruyendo sus prefijos. `batch_nominal_payment_runs` acumula rachas consecutivas del mismo destinatario y sólo inserta el importe de cada racha con el mismo `add_payment`. No presupone que las líneas estén ordenadas por destinatario. Rachas no consecutivas se reúnen mediante la inserción global original. El mismo mapa de sumas enteras por destinatario tiene una única representación canónica ordenada; la asociatividad de la suma garantiza igualdad de agrupación, incluidos cero y negativos en el helper puro (la economía obligatoria rechaza líneas no positivas). No se omiten pagos de saldo cero en el helper. Se conserva `exact_payment`, incluida la unicidad por datum y la igualdad completa de Output. No se introduce una lista de pagos del constructor.

L líneas, D destinatarios, R rachas: O(L+RD), peor caso O(LD), igual orden asintótico; si R=L, la comprobación de rachas puede aumentar costo. Sin nuevos mapas, consultas, índices, fan-out ni contención. SQL no aplica directamente. No se promete p95/p99 ni ahorro universal. El especialista debe mantener el hash y los bytes de C5E; el Core aplicado cambia y puede crecer. Las referencias de script y sus comisiones deben medirse. No firmar ni enviar.

## Validación

Tres pruebas JS de selector, siete casos Aiken `runs_group` (vacío, individual, repetido, alternado, distinto, cero/negativo, 16 líneas), 33 casos `runs_split` (coste Mint, 29 casos de composición/adversariales derivados de C5E y 3 casos multi-destinatario de Mint aislado). Los tres casos de Mint aislado no acreditan validez económica de su lote artificial. Compilar sin warnings, identidad de siete perfiles históricos y especialista C5F exacto, medir publicación y registro sintéticos. Comparar Distributed-6 y Shared-7 frente a C5E, y recipients-5 con control C5E nuevo para detectar penalización en ausencia de rachas; parámetros, versiones, fingerprints, topología, presupuestos por propósito y comisiones. No repetir pruebas de C5E ni matriz completa por rutina. Si alguna medición supera el límite, conservar evidencia negativa y detener. Si no hay beneficio relevante o hay regresión importante, preservar experimento sin seleccionarlo. No se ejecutó Aiken ni Mesh en autoría. No es perfil productivo, ciclo dual, fase 1, recuperación, registro real y margen operativo pendientes.


## Resultado local y dictamen

43/43 pruebas locales PASS. Build sin errores ni warnings.
Siete perfiles históricos preservados. Especialista idéntico
a C5E, 15934 bytes. Core de 9509 bytes, incremento de 104.

Publicación y registro sintéticos aprobados. Margen de
publicación del especialista: 186 bytes; registro: 46 bytes.

| Escenario | Ahorro memoria | Ahorro CPU | Ahorro lovelace |
|---|---:|---:|---:|
| Distributed-6 | 46000 | 14807195 | 2162 |
| Shared-7 | 55300 | 17784634 | 2914 |
| Recipients-5 | -18060 | -5837164 | -3023 |

Valores negativos representan incremento del costo.
Todos los cambios de ExUnits corresponden a Mint.
Spend y Withdraw idénticos. Tamaños de liquidación iguales.

Epoch 331, parámetros, versiones y fingerprints coincidentes.
Sin incremento del fan-out ni cambios de contención.

Se confirma el beneficio dependiente de rachas y la regresión
con destinatarios distintos. No se selecciona C5F por su
beneficio marginal, regresión observada y crecimiento del Core.

Se conserva C5E como base experimental y C5D como alternativa
de menor tamaño. La medición Recipients-5 de control C5E
queda disponible para la matriz definitiva.

Sin firma, envío, fase 1 ni despliegue.
Registro por referencia, recuperación y ciclo de vida pendientes.

Evidencia: runs/GF-FIX-003F3C5F-local-summary.json.
