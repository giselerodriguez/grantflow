# CORE-12A — Ciclo operativo del consentimiento y cotas de historia aplicada

Estado: candidato `dual-adaptive/v2`, en curso, no aceptación integral ni de producción. Base `92e768a54c2a1768eb41279e66540c962f4ae2e6`. Se mantiene GF-ARQ-002: Reference es hipotético; PostgreSQL realiza registro institucional, no custodia ni transferencia externa. No se modifica AE, GM, Reference, Cardano ni el perfil histórico v1.

## Contrato y separación de dominios

El contador histórico SQL de 001–008 limitaba todos los registros de consentimiento, utilizados o no. Reference limita los efectos aplicados, no materializa un registro durable de propuestas o firmas pendientes. La migración 009 conserva la semántica antigua para v1. Para v2 se separan:

| Dominio | Cota | Momento de contabilización |
|---|---:|---|
| Pendientes institucionales por proyecto | 65536 | Registro, hasta consumo/cancelación/expiración materializada |
| Evidencias de liquidaciones | 65536 | Liquidación aplicada |
| Evidencias de revisiones de términos | 65536 | Revisión aplicada |
| Revisiones de términos | 4096 | Revisión aplicada |
| Revisiones de cotización | 4095 | Cotización revisada (4096 versiones incluida génesis) |

La primera cota es operativa, no garantía económica común. Las cuatro restantes se derivan de `SETTLEMENT_LIMITS`, `REVISION_LIMITS` y `prepareRate` de Reference v3. Las cotas de ingresos, órdenes, líneas, bases y otros dominios no se modifican. El techo SQL existente de cabeza 20000 permanece; su equivalencia global no se acredita en este cambio. Las evidencias de cotización y cierre no gastan los cupos de liquidación ni revisión de términos; se conservan su propia historia y unicidad. No aplicar nuevos límites a retiros y cierre terminal. Una operación fallida no consume ningún cupo; el replay de un acuse válido no vuelve a contar efectos.

Los consentimientos SQL transitan de pendiente a consumido, cancelado o expirado. Consumido tiene `used_at` y nunca puede cancelarse; los otros dos estados terminales usan `retired_reason/retired_at`, sin borrar el contenido, el sello ni el identificador. Un estado terminal no vuelve a pendiente; una nueva autorización necesita identidad nueva. Expirar no revoca términos ni derechos económicos; tampoco altera la cabeza, vigencia contractual o saldos. Una autorización vencida ya era inutilizable antes de limpiar sus registros. Las identidades continúan reservadas en `version_evidence`, también ante colisiones con ingresos/versiones. Reference no registra propuestas: no se pretende igualar físicamente identidades reservadas por operaciones institucionales nunca aplicadas. La equivalencia buscada se refiere a historia económica consumida en el perfil común, no a igualdad de almacenamiento operativo.

## Realización PostgreSQL

009 añade contadores al proyecto, atributos terminales de consentimiento y un índice parcial de pendientes por proyecto y vencimiento. Reconstruye los contadores una vez a partir de datos existentes y verifica el conteo anterior y la correspondencia operación/sucesor de los consumidos. Si las cotas nuevas no admiten una historia previa, falla la transacción de migración; no trunca ni corrige cifras en silencio. No hay reescritura de comandos, sellos, recibos ni evidencias. `consent_count` sigue contando registros en v1; en v2 queda como dato legado a partir de 009 y no gobierna el nuevo registro. La migración requiere ventana de mantenimiento; no está acreditada en caliente.

- `register_consent` conserva controles de identidad, grant, reloj, cabeza, sello y reserva de evidencia. Para v2 comprueba e incrementa sólo pendientes.
- `consume_consents` preserva 006; valida familia y capacidad histórica antes de consumir, rechaza terminales, incrementa los contadores correspondientes y reduce pendientes en la misma transacción. Requiere el lock de proyecto que ya toma `apply_transition`. La transición/acuse se conserva atómicamente.
- `cancel_consent` requiere identidad institucional, grant Consent actual y coincidencia del actor y principal registrados. Sólo el propio registrante puede cancelar; no puede cancelar evidencia consumida. Repetir cancelación propia terminal no libera cupo dos veces. Devuelve estado terminal sin modificar la historia.
- `expire_consents` requiere grant Execute. Lote fijo de hasta 256 pendientes vencidos; en modo lógico usa `project.last_at` y en modo servidor el máximo de ese instante y reloj de servidor. El DTO no admite una fecha proporcionada por cliente. Puede operar en proyectos cerrados. No se eliminan filas. No autoriza gasto ni custodia.
- `read_consent_usage` requiere permiso Read y contexto/clock correctos. Devuelve sólo contadores, no contenido ni actores de los consentimientos. Nuevos puertos SQL parametrizados con DTO cerrado.

## Evidencia y auditoría

Tres casos Node nuevos: preparación sin consumo, unicidad de evidencias aplicadas entre familias y puertos nuevos cerrados/parametrizados. La regresión local de los ocho casos de mandatos pasa, sin incrementar el contador de casos nuevos. El SQL se prepara para un servidor descartable; seis grupos cubren instalación sobre historia existente, cancelación, expiración/lote 257, fronteras de pendientes/consumos, cotización/recuperación y carrera cancelación/ejecución/perfil legado. Las fronteras se ensayan mediante inyección administrativa explícita de contadores próximos a cotas; no acreditan la carga ni una historia íntegra de 65536 efectos. El lote usa registros reales por la función de registro. No se dispone de servidor PostgreSQL ni Docker en el entorno de preparación; la ejecución WSL permanece pendiente.

Fan-out: registro, cancelación o expiración tienen una llamada SQL cada uno; no se agrega una llamada por línea. Costo: búsqueda por PK, índice de pendientes y actualizaciones de contadores O(1) respecto de la historia en régimen; la verificación y actualización de consentimientos sigue el bucle previo de firmantes y la comparación de términos de 006. Los planes reales no se han medido. Expiración acotada a 256 filas por lote, sin nuevos locks globales de ejecución. Registro, consumo, cancelación y expiración serializan por proyecto; no se elimina la contención ya existente. Latencia p95/p99, I/O, WAL y comportamiento de migración pendientes. La carrera dirigida no reemplaza prueba bajo carga.

**Límites residuales:** la cota operativa puede saturarse temporalmente mediante pendientes aún vigentes; la liberación ocurre por consumo, cancelación propia o expiración materializada, no se cancela consentimiento ajeno arbitrariamente. Un actor autenticado podría generar muchos registros a lo largo del tiempo: la reserva permanente de identidad y evidencia completa conserva auditoría pero crece con el historial. Se necesitan políticas institucionales de tasa, retención/archivo y cuotas de almacenamiento en 12B, sin reciclar identidades ni borrar evidencia consumida; no se promete almacenamiento acotado indefinidamente. La revocación institucional global y el no renacimiento tras reotorgamiento institucional permanecen pendientes. No se implementa todavía Partitionable ni se generalizan las restantes autoridades económicas. La app no activa todavía estos puertos; la conformidad integral del perfil sucesor no está acreditada.
