# CORE-12A — Restricción de elegibilidad y revisión directa de máximos

Estado: candidato dual-adaptive/v2; no aceptación integral ni de producción. Base: 874ae5aff3467e310d0fc25fc987448cca7de1a8. Sigue GF-ARQ-002.

## Semántica

La elegibilidad es independiente de la capacidad monetaria. `EligibilityStatus` / `ReviseEligibilityStatus` revisa, por acuerdo, los conjuntos completos y canónicos de categorías y necesidades deshabilitadas. Sólo identidades existentes; sin duplicados; al menos una categoría habilitada. Una categoría deshabilitada bloquea sus destinos; el estado propio de cada necesidad permanece independiente. Es posible deshabilitar todas las necesidades. No se eliminan identidades, máximos, consumos ni derechos de recuperación. Restablecer exige nuevo consentimiento de los titulares directos afectados (incluidas partes requeridas por la política anterior); no se deriva esa facultad de un mandato de máximos. El cambio versiona el acuerdo y consume evidencia de revisión. No reactiva consentimientos de liquidación antiguos.

`AgreementDirect` / `ReviseAgreementDirect` permite revisión de máximos por titulares directos con política ausente, vencida o vigente, sin cambiar ámbitos, delegaciones ni restricciones. No hay fallback implícito desde una operación delegada. GM prepara; SP valida independientemente. AE no se modifica: la proyección excluye destinos deshabilitados. El SP impide igualmente liquidarlos por una vía directa.

## Realización

Seis archivos del candidato se consolidan en sus rutas actuales. Los bytes anteriores quedan en el commit base, sus manifiestos y logs no se reescriben. SQL añade 007, tablas de restricciones vinculadas a ámbitos históricos, consultas de planificación y controles de transición bajo el lock del proyecto. Migraciones 001–006 intactas. El perfil histórico rechaza las nuevas operaciones. No se modifica Cardano ni se migra ningún proyecto activo.

## Evidencia y límites

8 casos Node nuevos; 13 casos previos afectados ejecutados como regresión local (no se cuentan de nuevo). Seis grupos SQL preparados, pendientes de ejecución real. El log local conserva resultados. No hay mediciones de latencia ni planes SQL reales. La revisión de máximos reutiliza los bucles SQL existentes; no se acredita ausencia de N+1 ni de costo cuadrático. No se acredita seguridad institucional de producción.

Pendientes: generalización de facultades y revisiones de autoridades, equivalencia de cotas históricas (registros de consentimiento frente a efectos aplicados; no se cambia el límite sin contrato explícito), Partitionable, conformidad integral, concurrencia y rendimiento. No es un nuevo hito ni cierra CORE-12A.
