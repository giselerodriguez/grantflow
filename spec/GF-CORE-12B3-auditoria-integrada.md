# GF-CORE-12B3 — Auditoría comparativa integrada

Estado: INTEGRATED_AUDIT_CANDIDATE. Bloque 3 de 3. Sin aceptación productiva.
Base: 632ab91156ffa2009dc148119b7a8a9b882e6bd5.

## Alcance

GF-ARQ-002 y dual-adaptive/v2 permanecen congelados. Sólo se amplía
instrumentación de laboratorio. No se modifican contratos, migraciones,
AE, GM, SP, autorización, HTTP productivo ni dependencias.
Control: código actual en modo directo, objeto, migraciones 001–021.
Final: worker financiero de un slot, objeto, migraciones 001–023.
No confundir el control configurado con una reconstrucción binaria del
producto histórico. Es una comparación conjunta, no atribución causal
individual. No repetir las comparaciones diferenciales acreditadas.

## Instrumento y criterios

Ambas variantes: contenedor y volumen nuevos, imagen fijada por digest,
loopback, logins separados, OIDC local, pools 4, heavy 1, light 8.
Sin DSN externos, sin secretos en evidencia ni SQL provisto por HTTP.
El catálogo acredita cuerpos instalados de partition_selection,
expire_consents_detail y (sólo final) partition_registered_descriptor,
33 tablas con ENABLE y FORCE RLS. Preflight real de ambos pools.
En final se inyecta y retira un GRANT SELECT directo en el laboratorio:
el preflight debe rechazarlo. No es una modificación de las políticas.

Mismos fixtures y secuencia en cada variante:
- Preparar 128 necesidades x 16 financiadores (principales de una org),
  256 líneas Partitionable y 512 consentimientos registrados/cancelados.
- Control de 6 s con sondas pública/sesión a 50/s cada una.
- Aplicar 16 hijos (48 mutaciones), sondas simultáneas, verificar
  conservación 256/1536/0, cabeza 17, progreso y recibo exacto.
- 200 ciclos mixtos: preparar denso (Unsupported/atomic_line_limit,
  cobertura matemática 128, 2048 elegibles), expirar lote vacío con
  identidad nueva, reconciliar recibo exacto. 600 solicitudes pesadas
  secuenciales y sondas simultáneas. No hay cola pesada implícita.
- 50 olas de 4 expiraciones únicas: 200 solicitudes, exigir éxito y
  rechazos de admisión explícitos, sin reenvío. Consultar posteriormente
  todas las identidades: Confirmed para éxito, NotObserved para rechazo.
  NotObserved no prueba ausencia definitiva fuera de este fixture drenado.
- Oráculos de capital denso e historial sin desembolso adicional.

Final solamente: tras medición, nuevo plan de 32 líneas, dos hijos.
Tras COMMIT real del primer hijo se pierde artificialmente su respuesta.
Exigir 503 commit_outcome_unknown, descarte, única aplicación del hijo,
reconciliación Confirmed, comando alterado Conflict, scope ajeno denegado.
Continuar segundo hijo sin reintentar primero; cabeza 3, 32/192/0.
Revocar OwnReceipt, baja/reactivación y rechazo de epoch antiguo;
nueva sesión recupera recibo exacto. Sonda SQL causal de locks en el
mismo proyecto versus otro workspace. No mide failover real de disco.

Métricas: muestras crudas, nearest rank p95/p99 con umbrales existentes,
slots y descartes, throughput observado, SQL externo nominal 0/6/7,
telemetría de etapas, pg_stat_statements top/nested por separado, buffers,
WAL, CPU y RSS del proceso, event loop, tamaños de tablas, deadlocks.
Sondas EXPLAIN representativas bajo RLS después de campaña, no planes
cacheados de procedimientos. No sumar top y nested ni llamar filas
examinadas a rowsReturnedOrAffected. No inferir percentiles de 16 hijos.

## Aceptación y límites

Hard gates: instalación exacta de funciones, inventario RLS, preflight,
conservación y recibos, rechazo de conflictos y revocaciones, sin retry,
fan-out nominal de éxitos, sin descartes inesperados ni deadlocks,
contabilidad exacta de slots y saturación. Fallo bloquea cierre; logs se
preservan. El descarte inyectado es obligatorio y fuera de la medición.

Comparar p95/p99, costo SQL, CPU/RSS, carga efectiva y contención; no
inventar SLO ni inferir capacidad productiva de una pareja de campañas.
Heavy=1 serializa operaciones pesadas dentro de esta instancia; la prueba
no acredita paralelismo HTTP de mutaciones ni escalado multiinstancia.
Medición closed-loop pesada y sondas programadas; sólo un entorno local.
La campaña no invoca start.mjs: usa las mismas opciones de gateway y
servidor con un proveedor OIDC de prueba. El control de catálogo es del
laboratorio, no nuevo guard de arranque productivo. Verificación de
instalación y operación de despliegue queda en 12C. No sustituye pruebas
históricas de conformidad Reference/PostgreSQL ni una auditoría externa.

Después de resultados, cerrar CORE-12B.3 si la evidencia lo permite;
corregir exclusivamente defectos materiales. No abrir un cuarto bloque.
