# GF-CORE-07B6A — Auditoría de contratos de lectura y escrituras ambiguas

## Dictamen

Correcciones acotadas antes de aceptación integral. No constituye aceptación de producción, ni de navegador, ni una campaña completa de regresión CORE. No cambia los núcleos AE/GM/SP, el laboratorio, el servidor HTTP ni las dependencias.

### Base efectiva

- Snapshot `grantflow-main(20261214-041653).zip`, 7.532.606 bytes, 1.474 entradas. SHA-256 `39c559bed508339caa41eaf591d74324c5d6fefefa0480cace35e0fa299a3d01`.
- 148 huellas de la última base y delta 07B5 coincidentes. 18 resúmenes, 18 logs y 278 resultados históricos con sus SHA-256 y contadores acreditados; el primer log usa el reportero spec, los restantes TAP.
- Resumen 07B5: `9efffbeb4d9abb0ce7f1ccc8ca33fb1a10417488f8bb7890152a7f9ec914d469`.
- Lockfile `30df652dd07c2b918f3067090dac01e9a7838061ec0f72609eb85eb9a2e441c6`.
- El ZIP no incluye .git, node_modules ni dist. Se comprueba HEAD local por separado.

### Hallazgos corregidos

**A-01. Contrato de lectura incompleto (importancia alta para integridad de presentación).** Una respuesta alterada podía superar `view` con un saldo individual imposible, compromiso huérfano, total de compromisos incompatible o consumos de ámbitos inconsistentes. La aceptación del cliente no implicaba que SP aceptara una liquidación inválida. Se reproducen cuatro pruebas negativas. Ahora se reconcilian capital, desembolsos, devoluciones, residuales, titulares, referencias, acumulados por acuerdo/categoría/necesidad y pagos históricos, mediante mapas y recorridos lineales. No se exige que los consumos históricos estén bajo límites revisados ni que lo pagado sea menor que una valoración posterior. Se verifica forma de huella y límite del historial. La corrección no sustituye validación autoritativa ni prueba autenticidad de una respuesta coordinadamente falsificada.

**A-02. Escritura financiera sin acuse (importancia alta para uso correcto).** Simulación reproducible: el servidor registra realmente un aporte; el transporte pierde la respuesta. Antes el cliente propagaba un error genérico. Ahora `UnconfirmedWrite` distingue ausencia/respuesta incompatible de rechazo explícito; solicita actualizar catálogo y comprobar historial antes de reintentar. No realiza reintentos. En el composable se separa acuse confirmado de fallo de inspección posterior y se actualiza la entrada del catálogo con el acuse. El estado activo se invalida antes de escribir. La distinción se aplica a `apply`; las otras mutaciones de catálogo quedan para revisar. No garantiza exactamente una vez frente a decisiones manuales ni agrega idempotencia persistente. La rama de fallo de inspección del composable se revisó estáticamente; necesita prueba en Vue.

**A-03. Concurrencia local (control existente acreditado).** Dos escrituras con la misma cabeza: una aplicada, otra rechazada como obsoleta. Dos solicitudes, una operación registrada, sin reintento. El servidor ejecuta despacho síncrono en un proceso. No es prueba de aislamiento entre procesos ni de contención SQL.

### Evidencia nueva y regresión

La batería nueva falla 6 de 8 casos sobre la base original; después de corregir: 8/8. Son seis casos de prueba negativos que reproducen dos clases de defecto, no seis vulnerabilidades independientes. Se conserva la evidencia del fallo original. Regresión dirigida, por archivo, del frontend técnico y de los cinco incrementos Vue: 11 + 11 + 9 + 11 + 12 + 10 = 64 PASS. Un fallo intermedio de compatibilidad de mensaje en 07B2 se corrigió sin editar sus tests. TypeScript estricto de los cinco módulos API: PASS con tsc 5.8.3 (no vue-tsc). Logs en `spec/acceptance/audit/GF-CORE-07B6A-container-evidence.txt`. Los 64 resultados no se suman nuevamente a los 278 históricos.

### Rendimiento y fan-out

`off-chain/frontend-vue/benchmark.mjs`: Node 22.16.0, HTTP loopback, cliente TypeScript y servidor real en un proceso, cuatro compromisos, tres necesidades, tres acuerdos, dos ramas, cuatro operaciones, concurrencia 1; calentamiento de 10 y 100 muestras por acción. Una solicitud por muestra, sin escrituras durante muestras. Valores observados (ms; percentiles nearest rank):

| Acción | p50 | p95 | p99 | máximo |
|---|---:|---:|---:|---:|
| inspect | 5,714 | 11,867 | 25,701 | 27,979 |
| plan | 6,214 | 29,054 | 81,513 | 150,109 |
| compare | 7,728 | 15,577 | 21,393 | 25,269 |
| history | 8,542 | 14,652 | 18,698 | 22,357 |

Son mediciones descriptivas del entorno aislado, sin navegador, carga concurrente sostenida ni presupuesto de servicio público. No son SLA ni extrapolables a cardinalidades máximas. La comparación realiza dos evaluaciones internas. El historial exporta hasta 16 MiB y verifica hasta 2.048 operaciones; paginar en el cliente no reduce el volumen transferido. El despacho es síncrono: los límites de HTTP no constituyen un límite de CPU por cálculo. La API recibe hasta 34 MiB y un máximo de 8 conexiones; falta presupuesto de memoria y CPU bajo estrés. Los formularios y vistas extensos aún requieren medición de renderizado. El costo SQL, transacciones y locks persistentes no aplican al modelo en memoria.

### Seguridad y accesibilidad (revisión parcial)

Se mantiene CSP de recursos locales, control de Host/Origin, rechazo de claves de prototipo en el decodificador, límite de catálogo y controles de cabeza. No se encontraron usos directos de v-html/innerHTML/eval en `src`. Esto no es certificación XSS ni autenticación efectiva. La aplicación está restringida a loopback; no debe exponerse como servicio público. La evidencia de auditoría de dependencias es histórica de 07B1; no se repitió la consulta de vulnerabilidades en este entorno.

Contraste de pares CSS calculado estáticamente: texto principal 17,18:1 claro / 14,88:1 oscuro; texto de píldoras 4,56:1 / 4,53:1; botón primario 13,40:1 / 7,74:1. No constituye auditoría WCAG: deben verificarse foco, navegación por teclado, estados dinámicos, tamaños, zoom y desbordamiento en navegador real. El build y vue-tsc requieren las dependencias del lockfile, no presentes en el snapshot.

### Siguiente puerta de aceptación

07B6B: validar compilación y navegador, navegación/foco y estados de error, otras mutaciones de catálogo, carga y memoria representativas, reproducibilidad, regresión CORE restante por archivo y ciclo integral con evidencias exportadas. No se dará por acreditada una prueba visual solamente porque exista un resumen con flags de checklist: se distingue registro declarado de evidencia independiente. Ninguna operación real, autenticación efectiva, base SQL ni mainnet se incluye en esta fase.
