# GF-FIX-003F3C5D — Resolución de necesidad al construir cargos

**Estado:** ACCEPTED_INTERMEDIATE_CANDIDATE. Base experimental seleccionada: dual-budget-resolved. No desplegar.

Base funcional: `dual-budget-fused` (C5C), commit de partida informado `a6f967272474e88440ffb2c900f781e942c8d6f9`. Se preservan C5A, C5B, C5C y perfiles históricos. Se incorpora `dual-budget-resolved`, con sondas propias y mismo ABI. No modifica AE, GM, formato de órdenes, economía, tipos, datums, redeemers, política de autorización, custodias, Mint/Spend ni ciclo de vida. No incorpora la agrupación de C5B.

## Hipótesis y equivalencia

C5C hace una búsqueda de necesidad en `valid_line` y otra en `agreement_effect_once`. C5D conserva la resolución y validación de compromiso y acuerdo, importe positivo y conversión exacta en `valid_line_agreement`. Mueve la validación del vínculo de necesidad a `agreement_effect_resolved`, donde la misma búsqueda permite validar versión de valoración, destinatario y selección FULL_REQUIRED y derivar categoría del estado de necesidad. `traverse` retorna None ante cualquier vínculo inválido; no se sustituye rechazo por un expect ni se aceptan categorías declaradas por el constructor.

Las listas de estados están acotadas y sus identificadores son estrictamente ordenados y únicos, antes de resolver líneas. Cada línea válida según `valid_line_agreement` pertenece exactamente a un acuerdo tocado. La travesía de todos los acuerdos valida cada línea que le corresponde, y para cada una exige exactamente las tres comprobaciones de necesidad trasladadas y la existencia de la necesidad. La lista de cargos conserva el orden de C5C; cada cargo deriva la misma categoría, clave e importe. Si falla alguna validación, el resultado de composición es None y no se produce sucesor parcial. Se conserva `debit_dual_agreement_once`, acumulaciones C5C, historial completo de acuerdos tocados, sumas de deltas, correspondencia de estados y autorización antes/después. No se altera la atomicidad ni se relajan cotas. El orden de rechazo cambia: un vínculo inválido tardío puede costar más; la equivalencia de aceptación y sucesor no implica igualdad de costo. La prueba diferencial local es obligatoria.

Para L líneas, C compromisos, A acuerdos y N necesidades, se elimina una búsqueda de necesidad por línea (peor caso O(LN)) en estas dos etapas, no todas las búsquedas del protocolo. Complejidad asintótica global inalterada. Se conserva el filtrado por acuerdo y la lista de cargos, se sustituye map por traverse con Option. Sin estructuras auxiliares de indexación. El costo de traverse puede compensar la reducción: no se promete mejora de UPLC, tamaño ni latencia. Fan-out externo y contención inalterados, SQL no aplica directamente. p95/p99 pendientes.

## Validación preparada

60 vectores Aiken `resolved_vector`: 57 derivados del control C5C, dos rechazos tardíos (destinatario y versión de valoración) y un caso de dos categorías con importes esperados y sucesor exacto comparado con C5C. 43 `resolved_split`: matriz de integración/adversariales de C5C con sucesor autorizado comparado con C5C. Los cuerpos de pruebas anteriores se conservan; el generador amplía el módulo determinista. Autoría: tres pruebas nuevas JS de selector, una de generación determinista actualizada y una de fingerprint, PASS con Node v22.16.0. Sin Aiken ni Mesh instalados en autoría: compilación, identidades, ExUnits y tamaños pendientes de ejecución local.

Instrumentación off-chain adicional: `COST_MODELS` captura huellas SHA-256 de las representaciones REST y Mesh, Node y V8, en la misma ejecución de publicación/liquidación (sin nuevas consultas). Usa node:v8.serialize como C5C; no prueba equivalencia semántica entre fuentes ni identidad histórica por transacción. Comparar versión, huellas y parámetros con la captura separada C5C. No cambiar fixture, parámetros de evaluación ni auditor CBOR. Si hay discrepancias, no atribuir costos a la transformación sin un control comparable.

## Gates

Selector, generador y fingerprint JS por archivo; Aiken 60 y 43 por separado; un build; verificar identidad nominal (incluido monolítico), C3D, C5A, C5B y C5C y medir tamaño. C5C: especialista 15910 B, publicación 16174 B, registro inline 16314 B, margen 210/70 B. Si el tamaño lo justifica, publicación/registro sintéticos y Distributed-6 y Shared-7 (controles C5C ya medidos). C5C Distributed-6: 17041762 memoria, 7357032166 CPU, Withdraw 10667772/4449040328, comisión 2569130. Shared-7: 15162913 memoria, 6958390825 CPU, Withdraw 8720297/3911888594, comisión 2341119. Comparar por redeemer, tamaño, comisión, formas y parámetros. Distributed-7 sólo si aporta; matriz completa en selección definitiva. No firmar, enviar ni desplegar. Fase 1, registro por referencia, disponibilidad/recuperación de referencias, ciclo dual y margen operativo pendientes. C5E no se mezcla con esta hipótesis.

Conservar logs originales, SHA-256 y blobs staged. Dictamen sólo tras resultados locales. No modificar evidencia C5C ni anterior.


## Resultado local y dictamen

108/108 pruebas locales PASS. Build sin errores ni warnings.
Identidades de todos los controles anteriores preservadas.

Especialista: 15878 bytes de transporte, 32 menos que C5C.
Publicación estimada: 16142 bytes, margen 242.
Registro inline estimado: 16282 bytes, margen 102.

Distributed-6: 16869114 memoria y 7295202961 pasos.
Ahorro frente a C5C: 172648 memoria, 61829205 pasos
y 14899 lovelace.

Shared-7: 15105903 memoria y 6938339087 pasos.
Ahorro frente a C5C: 57010 memoria, 20051738 pasos
y 5216 lovelace.

Los presupuestos no Withdraw permanecieron idénticos.
No cambió el tamaño estimado de las liquidaciones.

Epoch 331, parámetros y fingerprints C5D coincidentes con
la captura independiente C5C. La identidad de cost models
por transacción histórica no está acreditada.

C5D se selecciona como base experimental intermedia.
Distributed-7 no medido. Matriz definitiva pendiente.
El orden de rechazo cambia y el costo de casos inválidos
no tiene garantía de mejora universal.

Sin firma, envío, fase 1 ni despliegue.
Registro por referencia, recuperación, ciclo de vida y
margen operativo pendientes.

Evidencia: runs/GF-FIX-003F3C5D-local-summary.json.
