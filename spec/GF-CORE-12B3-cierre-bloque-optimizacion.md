# GF-CORE-12B3 — Cierre del bloque de optimización

Fecha: 17/12/2026 UTC.
Estado: OPTIMIZATION_BLOCK_ACCREDITED_EXPERIMENTAL.
Bloque 2 cerrado. CORE-12B.3 permanece abierto.
Sin aceptación productiva.

Base: f442515246c7d0d116e4c248fb32d44dc4857976.

## Integridad

2377 rutas congeladas preservadas.
11 evidencias WSL exitosas con hashes exactos.
Preservación de fuentes, manifiestos y variantes anteriores.

## Expiración

Se acepta la migración aditiva 023.
Seguridad y equivalencia: 3/3 grupos SQL.
600 expiraciones vacías medidas, 300 por variante.

Checkpoint de 512 consentimientos antes de ANALYZE:
buffers top-level 108672/2509.
Sentencia relevante: 106253/200.
Reducción top-level: 97.69%.

Después de ANALYZE: 2669/2541.
Se conserva el índice parcial existente.
No se ejecuta UPDATE de consentimientos en lotes vacíos.
Se conservan autorización, lock, cutoff, recibos,
cardinalidad, atomicidad, rollback y protección de evidencia.

Las sondas no reproducen el plan cacheado exacto.
No se atribuye causalidad exclusiva al planificador.

## Transporte computacional

34/34 pruebas Node de la campaña inicial.
11/11 pruebas de regresión de la decisión definitiva.
Dos campañas HTTP y 126 cuantiles recalculados.

Dense 128x16, objeto/texto:
Preparación p95: 67.47/70.44 ms.
Preparación p99: 76.40/83.00 ms.
Pública p95 desde slot: 13.79/14.95 ms.
Sesión p95 desde slot: 17.63/19.00 ms.
RSS máximo acumulado: 422.7/420.2 MiB.

No se acredita beneficio HTTP neto del texto.
Se conserva objeto como representación predeterminada
y texto como variante experimental reproducible.
Se mantiene el aislamiento computacional.
Sin nuevos workers, pools ni dependencias.

La regresión final WSL terminó con EXIT_CODE=0.
No se repiten campañas cuyos caminos permanecen intactos.

## Balance del bloque

Aislamiento computacional:
reducción pública p95 del 50.2% en escenario denso mayor.

Partitionable:
reducción SQL anidado del 70.5% y duración del 52.7%
en el escenario de 256 líneas y 16 particiones.

Expiración:
reducción del 97.7% en buffers del checkpoint 512
antes de ANALYZE.

Comparaciones independientes, no acumulables.
No constituyen garantías universales ni SLO productivos.

## Continuidad

No incorporar nuevas optimizaciones sin defecto medido.
Iniciar bloque 3: auditoría comparativa y endurecimiento
del sistema integrado con migraciones 001–023,
worker financiero y representación objeto.

Evaluar carga mixta, contención, recuperación,
presupuesto de recursos y regresiones de seguridad.
Verificar instalación de migraciones y preflight.

Preservar independencia AE/GM/SP y contratos económicos.
GF-ARQ-002 vigente.
