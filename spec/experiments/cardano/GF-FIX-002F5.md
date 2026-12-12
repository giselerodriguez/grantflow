# GF-FIX-002F5 — Cierre experimental y reproducibilidad

Fecha: 2026-12-12. Base reconstruida a partir de entregas incrementales; auditoría externa reporta commit `9b64124b48c65a3aa2c5ed8012bd093485509118`, no comprobado contra el checkout. La evidencia nominal F4C queda acreditada como ejecución sintética reportada por la operadora. No equivale a autorización de producción. El nuevo control escalar F5 queda pendiente de ejecución con Mesh real.

## Evidencia y decisión

[Transcripción del laboratorio y resumen de pruebas](runs/GF-FIX-002F4C-local.txt); [protocolo experimental](GF-FIX-002F4C.md). Seis spends, un mint de recibo y un withdraw cero en modular (ocho redeemers). Original: siete. Contexto común, epoch 331, 130 ADA. Los hashes, presupuestos individuales, comisiones y diferencias se preservan en la transcripción. El tamaño estimado de publicación Core 14759/16384 B deja 1625 B (9,92%); Specialist 11358 B deja 5026 B. No se afirma tamaño firmado real. El tiempo de una construcción no es p95/p99. No hay firma ni envío.

Se observa convergencia arquitectónica: los problemas recientes son de presupuesto computacional, reproducibilidad y condiciones de aceptación, no una obligación de redefinir el dominio. Se adopta como base de evolución la sonda modular, preservando AE/GM/SP independientes. No se reemplaza el validador previo, no hay migración implícita; modificar el especialista implica nueva política/dirección del Core.

## Gate y comparación de fuentes

Los dos laboratorios comparten una comprobación obligatoria de 14 escalares de Mesh/REST: epoch, tamaño de tx, coeficientes de fee, costo UTxO, depósito de credencial, límites ExUnits, tamaño de valor, porcentaje y cantidad máxima de inputs de colateral, precios de ejecución y costo base de referencia. Ausencias o discrepancias abortan antes de construir. No se completan campos ausentes con valores por defecto. Los aliases admitidos son explícitos; precios decimales se comparan por representación decimal canónica, no tolerancia. No se garantiza igualdad de modelos de costo ni de reglas completas de ledger; ambas variantes usan el mismo contexto Mesh. No se agregan consultas. Referencias API: https://meshjs.dev/guides/custom-provider y https://meshjs.dev/apis/txbuilder/options. El nombre exacto de campo de tarifa de referencia y los demás campos deben confirmarse con SDK 2.0.1 instalado; una ausencia es un bloqueo del laboratorio, no un permiso para omitir la prueba.

Después de cada cambio relevante de Aiken, `just check-modular-publication` recompila y construye las tres transacciones sintéticas con parámetros efectivos. Rechaza script bruto que no cabe y publicación con cota firmada superior al máximo vigente. >=90% de ocupación genera advertencia; <=75% es margen saludable, 75–90% seguimiento, 90–100% riesgo elevado (criterios internos, no ledger). No se agrega consulta obligatoria al build/test offline. Este gate utiliza la fixture actual y deberá extenderse si cambian ABI, tamaño de parámetros, especialistas o tipos de transacción. No demuestra publicabilidad de todas las instancias.

## Registro de hallazgos de auditoría externa

| ID | Tratamiento | Estado |
|---|---|---|
| H01 | Gate de publicación por cambio relevante; medir antes de separar más. | Control añadido, confirmar localmente; margen sigue reducido. |
| H02 | Titularidad, disponibilidad, republicación y recuperación de referencias y depósito de credencial. FIX-004/005. | Abierto. |
| H03 | Inmutabilidad explícita; no custodia en versiones intermedias, no migración automática. | Decisión documentada, migración fuera del alcance actual. |
| H04 | Comparación escalar Mesh/REST en ambos laboratorios y pruebas de discrepancia. | Implementada; Mesh real pendiente. |
| H05 | Recalcular comisión integral e integridad de scripts o acreditar fase 1 de nodo. FIX-006/008. | Abierto. |
| H06 | Medir frontera de topologías, ExUnits, contención y latencia. FIX-006/007. | Abierto. |
| H07 | Archivar resultado F4C, incluidos hashes y presupuestos. | Cerrado documentalmente (evidencia reportada). |
| H08 | Distinguir estado vigente de incrementos históricos en README y especificaciones. | Actualizado; revisión integral de documentación en FIX-008. |

Auditor externo reporta 462 pruebas JS aprobadas, 21 archivos bloqueados por dependencia ausente, 704 casos Aiken declarados (no ejecutados independientemente). No sumar con las 297 pruebas de la secuencia propia. Las 49 pruebas Aiken y las 39 del último laboratorio fueron reportadas por la operadora. No se vuelven a atribuir como ejecuciones nuevas.

## Aceptación local F5

`node --test --test-reporter=spec experiments/tests/modular-parameters.test.mjs` desde off-chain (47 casos). Ejecutar `modular-publication-check.mjs` y `modular-settlement-check.mjs` con el blueprint existente y SHA-256; archivar nuevos resultados separadamente. Si un parámetro falta o no coincide, detener, inspeccionar representación del SDK y corregir sin sustituirlo con REST. No se requiere Aiken nuevo para F5, que no modifica validadores. No desplegar. FIX-003A puede formalizarse en paralelo sin depender de estos resultados; no se habilita el perfil adaptativo en ledger.
