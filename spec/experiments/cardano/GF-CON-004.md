# GF-CON-004 — Intercalaciones controladas y revalidación

Estado: ensayo determinista offline y diseño de ensayo de red; no se construyeron, evaluaron, firmaron ni enviaron transacciones nuevas.

## Pregunta e hipótesis

¿Cuándo impide una transición que otra use un candidato previamente construido? ¿Es suficiente renovar sus referencias? CON-001 identifica intersecciones físicas; CON-002 protege intentos locales por identidad y CON-003 incorpora coherencia de observación en P9-B. Se estudian ahora secuencias de transiciones y el contrato de revalidación de SP, sección 6, en particular SP-I02, I03, I06 e I08. No se presume independencia por tener financiadores distintos ni por carecer de intersecciones de gasto.

## Método offline

`concurrency-scenarios.test.mjs` contiene dos oráculos explícitamente experimentales. El primero aplica cambios al conjunto de referencias disponibles y contrasta sus resultados con `analyzeInputContention`. Supone una base común, candidatos inicialmente disponibles, éxito válido o un fallo de fase 2 incluido cuando se indica. No genera salidas ni valida reglas de ledger: cuando se ensaya renovación, el sucesor es sintético. Un rechazo de fase 1 no consume recursos en el modelo; un fallo de fase 2 incluido retira colateral sin aplicar la transición financiera. No modela la creación del retorno de colateral. Estas distinciones siguen las premisas y fuentes de CON-001.

El segundo oráculo expresa solamente capacidad residual acumulada, conservación, límites de necesidades y unicidad de la identidad económica. Supone autorización, elegibilidad y contenido ya validados; los identificadores y contenidos son etiquetas sintéticas, no hashes criptográficos. No comprueba destinatarios, pagos, vigencia, firmas, canonicalización ni estados de cierre. No es una segunda implementación productiva del SP ni un scheduler. Sus mapas se copian para mantener inmutabilidad de los fixtures, no como propuesta de persistencia.

## Resultados ejecutados

Node 22.16.0, `node --test --test-reporter=spec experiments/tests/concurrency-scenarios.test.mjs`: 19/19 PASS; sintaxis 1/1. Ocho pares de candidatos se prueban en ambos órdenes. En cada caso se contrastan las referencias faltantes del oráculo con los resultados del analizador existente y con los valores esperados explícitos.

| Escenario | A antes de B | B antes de A |
|---|---|---|
| Disjuntos, raíz y script de lectura comunes | Ambos disponibles | Ambos disponibles |
| Compromiso común | B obsoleto | A obsoleto |
| Necesidad común | B obsoleto | A obsoleto |
| Predecesor común | B obsoleto | A obsoleto |
| Fondeo común | B obsoleto | A obsoleto |
| A consume PROJECT; B lo referencia | B obsoleto | Ambos disponibles |
| Colateral común, ambos exitosos | Ambos disponibles | Ambos disponibles |
| B gasta el colateral de A, ambos exitosos | Ambos disponibles | A obsoleto |

Disponibilidad no implica validez ni admisión. Dos pruebas adicionales distinguen rechazo de fase 1 de pérdida condicional de colateral en fase 2. Una secuencia de tres candidatos (gastos de X, X+Y, Y) obtiene dos progresos si se empieza por X, y uno si se empieza por X+Y: la contención no es transitiva y el orden importa. No es una política de scheduling ni una medición de throughput.

El oráculo financiero comprueba cinco secuencias con órdenes inicialmente admisibles por capacidad: saldo restante suficiente, exceso de compromiso, exceso de necesidad, replay y conflicto de contenido con misma identidad. Dos lotes con excesos acumulados se rechazan sin mutación parcial. En el caso integrado, A dispone de 10, la primera orden usa 6, la segunda pide 5. La referencia original queda obsoleta; su renovación sintética elimina ese impedimento pero la orden sigue excediendo el saldo de 4. Se verifican conservación, límites, identidad y ausencia de efectos sobre los estados rechazados dentro del modelo. No se afirma haber probado los validadores con estos nuevos candidatos.

## Ensayo de red propuesto (requiere decisión explícita)

No repetir P0–P9 ni reiniciar Yaci. Preferir devnet existente, si su estado actual y fondos permiten aislar los casos. Comenzar con preflight estrictamente de lectura: red, política, blueprint, estados vigentes, intervalos de órdenes, UTxOs independientes de fondeo y colateral. No compartir secretos. Si no se puede aislar una variable, registrar el caso como no realizable con la base disponible; no crear otro proyecto sin acuerdo.

- Caso R1: dos órdenes distintas, compromisos y necesidades disjuntos, predecesores distintos, fondeo y colateral distintos; raíz y reference script comunes. Construir y evaluar ambos candidatos contra la misma base. Sólo si se aprueba el ensayo, transmitir una vez cada uno y observar ambos hashes, verificar dos recibos, deltas financieros, firmas, conservación y coherencia de inclusión.
- Caso R2: órdenes y estados financieros disjuntos, mismo predecesor de registro, fondeo y colateral separados. Construir y evaluar contra la misma base. Con aprobación explícita, enviar una vez cada candidato; conservar la atribución de cualquier rechazo y observar hashes conocidos. No asumir de antemano qué candidato gana, ni confundir rechazo del proveedor con rechazo del ledger. Reconstrucción sólo después de reconciliar el intento anterior, verificar su situación y aprobar expresamente el nuevo intento. El journal CON-002 no tiene liberación automática ni está integrado en estos drivers.

No inducir un fallo real de fase 2 sólo para comprobar pérdida de colateral. No presentar envíos solapados como prueba de ejecución simultánea del ledger. Los escenarios restantes se mantienen offline salvo necesidad justificada. Si se ejecutan R1/R2, conservar CBOR, referencias, hashes, respuestas, tiempos, snapshots y controles negativos originales; registrar número de consultas y conflictos, sin extrapolar percentiles ni throughput de dos ensayos. El criterio de aprobación de R2 es que nunca se produzcan dos consumos válidos de la misma versión, no una forma concreta de error HTTP.

## Auditoría

- Arquitectura y sintaxis: un archivo de pruebas, sin módulo productivo nuevo ni dependencia de AE, GM, MeshJS o wallets. Se usa el analizador existente; los oráculos no se exportan.
- Contratos y seguridad: expectativas derivadas de SP-I02/I03/I06/I08; no cambia el protocolo ni prueba autenticación, atomicidad efectiva del ledger o finalidad.
- Fan-out y costo SQL: cero consultas externas, SQL no aplica. No se modifica el camino productivo.
- Latencia: no se midió latencia de red, p95/p99 ni presupuesto de servicio.
- Concurrencia: secuencias deterministas, no procesos concurrentes de red. Se distingue obsolescencia física de admisibilidad económica. No se introduce lock global, reenvío automático o reserva.
- Complejidad: los oráculos copian mapas y conjuntos de fixtures pequeños; no se propone su uso en producción. El analizador existente conserva su costo lineal esperado por par.
- Integridad: no se modifican drivers, evidencia archivada, validadores ni blueprint. CI pendiente de ejecutar este archivo nuevo en el entorno objetivo.

La decisión de ejecutar R1/R2 o cerrar la etapa con alcance offline debe quedar explícita. CON-005 consolidará conclusiones y pendientes antes de recuperación y cierre financiero.
