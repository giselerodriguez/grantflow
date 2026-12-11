# GF-PREPROD-P9-C-SWEEP — Barrido de saturación

## Diseño congelado

37 alternativas independientes del plan auditado `6fc8e2d755f0f678b5c1a7abae89e2ab1c6bdaf4b7183f0f2e2a390f5b9c87d5`, sobre la misma base 10-B. El primer caso reproduce exactamente el candidato y auditoría del piloto (SHA `b992d47e8907d9e22727112f2cd4d9e25324e4d70a2f41800828a8b483cacac6`). No se cambian las matrices, contratos, wallets ni scripts históricos. No se construyen firmas, no se envía ninguna transacción; el proveedor tiene el envío bloqueado. Se comprueba red, blueprint, parámetros, estado e identidad del script de referencia antes de iniciar. Parámetros verificados nuevamente al final.

## Clasificación

- `built_after_evaluation`: candidato final sin firma, auditoría estructural y económica, dos respuestas del evaluador concordantes con los redeemers, totales del constructor y límites reales.
- `build_guard_exunits_exceeded`: error exacto `EXUNITS_EXCEEDED`, dos respuestas concordantes, suma igual al detalle del error y exceso comprobado de memoria o CPU. Se audita el último candidato intermedio con límites relajados exclusivamente en el auditor offline, sin cambiar los límites reales ni la construcción. Se preserva la información de límites excedidos. No se afirma rechazo de ledger.
- `unattributed_error` / `error`: cualquier falla inesperada, incluyendo error del proveedor, discrepancia de CBOR, guard no atribuible, parámetros o estado distintos. Se detiene la serie y preserva evidencia; no se imputa como saturación. No hay reintentos automáticos. Si se interrumpe abruptamente el proceso, el último caso en curso puede no quedar archivado; no hay mutación on-chain.

Se valida que las dos solicitudes de evaluación mantienen el mismo contexto económico (entradas, referencias, firmantes, mint, salidas económicas y datos de redeemers). Se registra cada serialización, CBOR de evaluación, presupuesto por redeemer, tamaño y comisión estimados. Para preservar trazabilidad, se conserva un snapshot completo después de cada caso. Bloques y referencias de los nueve conjuntos deben coincidir con el estado inicial y 10-B; no se trata de una prueba de irreversibilidad ni de atomicidad de lectura del indexador.

## Instrumentación y costo

Secuencial, sin firma, sin envío; 9 conjuntos por snapshot, un snapshot inicial y 37 posteriores. Si cada dirección tiene una única página: 342 GET de direcciones + 1 genesis + 2 epoch = 345 GET explícitos; se cuentan las llamadas reales y los bytes de cuerpos de respuesta JSON exitosos, no bytes de red comprimidos ni llamadas internas del SDK. Se esperan dos evaluaciones por caso (74 si completan todos). Se registra tiempo de construcción y evaluación; la persistencia del expediente queda fuera de la medición de construcción. El piloto histórico sí incluía escrituras dentro de la construcción, por lo que no se comparan latencias como si fueran equivalentes. La escritura atómica reserializa el expediente creciente por caso; el número de casos está acotado a 37. La validación del plan se repite por caso en `defineCase`, priorizando integridad y reutilización del módulo histórico; ambas cuestiones se revisarán en refactorización. No hay medición de p95/p99 de tráfico real, contención ni fan-out interno. SQL no aplica.

## Archivos nuevos

- `off-chain/experiments/preprod-saturation-sweep.mjs`
- `off-chain/experiments/lib/preprod-saturation-sweep-audit.mjs`
- `off-chain/experiments/tests/preprod-saturation-sweep.test.mjs`
- Este informe y auditoría independiente del piloto.

10 pruebas nuevas: piloto real, bloque alterado, serialización alterada, evaluación divergente, segundo CBOR incorrecto, guard simulado sobre CBOR real, error de red, ausencia de exceso, detalle del guard incorrecto, evaluación rechazada. 72 pruebas locales en el subconjunto antes del último ajuste de comprobación económica y totales; las 10 nuevas se repitieron después del ajuste. Se espera 204 pruebas completas en el repositorio de Gisele. El driver pasó control sintáctico, no ejecución de Mesh/Blockfrost local. El guard se probó con un límite simulado; sus resultados reales están pendientes.
