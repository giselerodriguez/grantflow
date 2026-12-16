# CORE-12A — Constitución coherente con mandatos explícitos

Base: `1c9c0c7047d36df4769ee7e084a0f7487da6b327`. Candidato `dual-adaptive/v2`. GF-ARQ-002, GF-ECON-001 §§3, 5, 7, GF-ECON-002. No aceptación integral ni de producción.

## Defectos y resolución

El candidato anterior podía dejar una política sin mandatos o con facultades múltiples mediante una revisión consentida, pero Reference rechazaba esa misma representación en la constitución. El configurador institucional sólo admitía el wire antiguo (un delegado de máximos por parte). Se reproduce en el candidato anterior: política inicial vacía con dos titulares `Rejected genesis_revision_policies`; regla inicial versión 2 `Applied`; política inicial versión 2 `Applied`. SQL 004 exige versión inicial 1 para ambas. La comparación es estática respecto de SQL; no se atribuye ejecución SQL al contenedor de autoría.

- Reference v3 valida las políticas iniciales con el predicado de mandatos existente, separa titulares y facultades, exige versión 1, identidad única y vigencia en el instante inicial. Admite política vacía, parcial o múltiple; la ausencia de mandato completo no concede una autorización delegada. Las reglas iniciales deben tener versión 1. No se modifica Reference histórico.
- El puerto sucesor admite el DTO explícito con `requiredParties` y conserva el DTO anterior. No recibe autorización efectiva del cliente. El corpus nuevo transmite las partes explícitamente, sin modificar el traductor histórico.
- Migración 011: conserva el cuerpo de configuración 004 salvo la rama de políticas iniciales. Sólo v2 admite titulares explícitos, verifica presencia del financiador, ausencia de duplicados, facultades, ámbitos y vigencias; índices únicos de 008 impiden duplicar parte/actor por facultad o identidad de mandato. Rechaza reutilizar una identidad de política entre acuerdos del proyecto v2, incluido el wire anterior. No cambia configuración ya registrada. No abre una ruta de reconfiguración: mantiene grant Configure, lock, términos no configurados, cabeza cero, control de reloj y atomicidad. No amplía ACL. Se conserva el camino v1 y el registro íntegro de génesis. Una configuración inválida debe revertir todas sus escrituras en la misma transacción.
- Se adopta la cota institucional de 512 grants totales al constituir un proyecto también en Reference; no se alteran los límites de revisión posterior (8192 grants totales, 512 por política). Es una cota del perfil inicial, no un límite universal. No se altera el límite histórico de consentimientos ni el capital.
- La confianza en el actor Configure para declarar los términos iniciales es la del modelo institucional existente. La configuración no demuestra por sí misma la aceptación individual externa de los titulares. Esa frontera debe acreditarse en 12B; no se inventan firmas ni recibos. Las revisiones posteriores mantienen las exigencias de consentimiento.

## Auditoría de completitud y límites

| Capacidad | Estado y decisión pendiente |
|---|---|
| Máximos, elegibilidad, delegación de acuerdos | Revisiones específicas ya acreditadas; constitución explícita implementada y SQL pendiente. |
| Fórmulas y bases | Revisión de regla por titulares directos existe en 10C; autoridad de regla ligada al financiador y ámbito/efecto/baseId estables. No se declara generalizada la transferencia de autoridad ni la creación/eliminación arbitraria de reglas. |
| Valoración y autorización | Existen revisiones por autoridad fija, ligadura de versión, vigencias y protección del histórico. No se admite sustituir unilateralmente al titular ni reabrir una vigencia vencida por la vía existente. |
| Cotización | Revisión por autoridad fija, versión y tasa representable; no acredita fuente de precio externa. |
| Partitionable | Candidato verificado en escenarios 16+1 y de máximo compartido. Rechaza dividir una misma necesidad o un mismo compromiso. En particular, un compromiso que financia 17 necesidades no es representable por este candidato. No se declara que el contrato universal exija esa restricción. La composición con capital compartido requiere distinguir referencia consentida y versión efectiva; no relajar la verificación de versión ni modificar automáticamente líneas consentidas. No se modelan obligaciones cruzadas indivisibles nuevas. |
| Cotas y perfil | Consentimientos y límites históricos dirigidos acreditados; todavía no conformidad integral. |

No se amplía el alcance de mandatos de acuerdo a otras autoridades sin delimitar su titularidad, facultades, vigencia y revocación. Las diferencias de garantía institucional/hipotética permanecen. Antes de cerrar 12A hay que delimitar el perfil aceptado, cerrar las incompatibilidades que contradigan ese perfil y contrastar escenarios comunes independientes. La decisión de si el perfil inicial debe permitir particiones de un compromiso compartido o transferencias de autoridades distintas del mandato de acuerdo requiere aprobación explícita; no se recorta el contrato retrospectivamente para declarar éxito.

## Evidencia y costo

Cinco casos Node nuevos y 41 regresiones directamente afectadas por archivo, sin volver a contabilizarlas. Cuatro grupos SQL preparados para entorno PostgreSQL descartable: migración sobre historia existente; titulares sin mandatos; mandatos parciales y múltiples; rechazo/rollback/identidad y v1. No hay postgres, psql ni Docker disponibles en autoría. Se verificó sintaxis Python y ejecución Node; SQL aún no ejecutado. No se modifica AE ni GM, ni migraciones 001–010.

Fan-out: una llamada de configuración, sin llamada de red por mandato. Costo SQL: la configuración preexistente usa inserciones por fila; nuevo control de identidad de política consulta el conjunto acotado por proyecto (hasta 512 políticas); no se declara complejidad lineal ni ausencia de N+1 interno. No se toca el camino caliente de liquidación. Concurrencia: lock del proyecto en la configuración, sin lock global nuevo; la migración de función requiere evaluación operativa. Latencia: sin nuevas mediciones p95/p99, sin afirmaciones de rendimiento. Revalidación completa repetida de manifiestos, autorización institucional global, cuotas operativas, planes SQL representativos y carga mixta siguen pendientes. No RF-ARQ-002 satisfecha.
