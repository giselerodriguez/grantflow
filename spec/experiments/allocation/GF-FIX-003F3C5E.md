# GF-FIX-003F3C5E — Correspondencia exacta emparejada

**Estado:** ACCEPTED_INTERMEDIATE_CANDIDATE. Base experimental seleccionada: dual-budget-paired. No desplegar.

Base funcional `dual-budget-resolved` (C5D); HEAD informado `151303d9e5f04e2e0c1a2b7ac6cd4291875dab33`. Nuevo perfil `dual-budget-paired`. No cambia AE, GM, ABI, composición económica, autorización, Mint, Spend, selección ni clasificación de estados protegidos. No mezcla C5B ni agrupación de pagos.

## Hipótesis y equivalencia

C5D llama dos veces a `lean_exact_outputs`, que comprueba cardinalidad, unicidad de tokens esperados y pertenencia por igualdad completa de Output. C5E conserva ambas pertenencias y cardinalidades, y recorre las dos listas esperadas de forma emparejada: exige igualdad de tokens en cada posición, ausencia del token anterior en el resto de la lista anterior y pertenencia exacta de ambos outputs en sus conjuntos reales respectivos. La recursión exige agotamiento simultáneo. La unicidad anterior implica unicidad posterior porque las secuencias de tokens son iguales. Cada esperado tiene exactamente su propio NFT unitario; tokens distintos implican outputs distintos, luego P pertenencias distintas sobre P outputs reales prueban biyección por cada extremo. Se conserva `unique_refs(inputs)` y la clasificación/exclusiones autenticadas por Mint. Igualdad completa incluye dirección, valor, datum y reference_script. Las listas reales pueden permutarse sin cambiar aceptación; sólo se emparejan las listas esperadas internas.

La exigencia de igualdad de secuencias no es una restricción nueva alcanzable en una liquidación válida: `compose_authorized_states_resolved` utiliza traversals que preservan orden; `commitment_effect_fused` actualiza balance/disbursed sin cambiar commitment_id; `debit_dual_agreement_once` sólo reemplaza budget; `credit_dual_need` sólo paid; `successors` conserva identidad y depósito y reconstruye el autorizado en orden. Las semillas permanecen iguales en ambos extremos y su asociación con el identificador se verifica en `commitment_outputs`. Los tokens de acuerdos/necesidades derivan de sus claves inmutables. Colisiones entre tipos siguen rechazadas por unicidad global, sin asumir resistencia a colisiones como sustituto de prueba. El predicado emparejado puede rechazar pares artificiales con cambio de identidad que el predicado independiente aceptaría; no se afirma equivalencia para transiciones arbitrarias ajenas a C5D.

Para P estados, se ahorra una pasada de unicidad de peor caso P(P-1)/2 comparaciones de tokens, a cambio de P igualdades entre extremos y una recursión emparejada. No cambia O(P²) ni se evita construir los outputs esperados. ExUnits, tamaño y orden de rechazo pueden variar. No promete mejora universal, ni de latencia p95/p99. Fan-out externo, SQL (no aplicable directamente), concurrencia y contención sin cambios.

## Validación

3 tests JS de selector ejecutados en autoría Node v22.16.0. 9 tests Aiken privados `paired_custody` y 46 tests `paired_split` preparados: 41 derivados de integración C5D (no se duplican dos pruebas puras de autorización sin cambios), cinco adicionales de permutación de inputs, datum, dirección, referencia de script y referencias duplicadas. Casos privados verifican cardinalidad, tokens repetidos incluso con outputs distintos, cambio de identidad, permutación real, duplicados y valor incorrecto. Los controles C5D y anteriores conservan sus cuerpos. No se ejecutó Aiken ni Mesh en autoría; compilar y verificar identidad de los seis perfiles históricos incluido monolítico nominal. Mantener fingerprints dentro de cada evaluación, igual que C5D. No modificar evidencias previas.

Referencia C5D: especialista 15878 B, publicación estimada 16142 B, registro inline 16282 B; márgenes 242/102 B. Distributed-6: 16869114 memoria, 7295202961 pasos, Withdraw 10495124/4387211123, comisión 2554231, 11971 bytes estimados. Shared-7: 15105903 memoria, 6938339087 pasos, Withdraw 8663287/3891836856, comisión 2335903, 9906 bytes estimados. Comparar por redeemer, fixture, parámetros, cost models, tamaños y comisión. Si publicación no cabe, registrar evidencia negativa y detener antes de otras evaluaciones según dictamen. No repetir matriz histórica por rutina; selección definitiva requiere matriz y margen operativo. Sin firma, envío, fase 1, registro real ni despliegue. Recuperación y ciclo dual pendientes.


## Resultado local y dictamen

58/58 pruebas locales PASS. Build sin errores ni warnings.
Identidades de todos los controles anteriores preservadas.

Especialista: 15934 bytes, 56 mas que C5D.
Publicacion estimada: 16198 bytes, margen 186.
Registro inline estimado: 16338 bytes, margen 46.

Distributed-6: 16697723 memoria y 7242186021 pasos.
Ahorro frente a C5D: 171391 memoria, 53016940 pasos
y 12872 lovelace.

Shared-7: 14890934 memoria y 6871181441 pasos.
Ahorro frente a C5D: 214969 memoria, 67157646 pasos
y 16405 lovelace.

Los presupuestos de Spend y Mint permanecieron identicos.
No cambio el tamano estimado de las liquidaciones.
Parametros, versiones y fingerprints por ejecucion
coincidentes con C5D.

C5E seleccionado como base experimental intermedia por
su ahorro computacional en ambas topologias.
No domina a C5D en tamano: se conserva C5D como
alternativa de menor tamano.

Margen de registro inline critico: 46 bytes.
Registro por referencia pendiente.
Distributed-7 no medido. Matriz definitiva pendiente.

Sin firma, envio, fase 1 ni despliegue.
Recuperacion, ciclo de vida y margen operativo pendientes.
No se afirma mejora universal ni estadistica de latencia.

Evidencia: runs/GF-FIX-003F3C5E-local-summary.json.
