# AGENTS.md — GrantFlow

## Identidad, alcance y precedencia

GrantFlow es un protocolo adaptativo de financiación cooperativa con infraestructuras de ejecución desacoplables. No es una aplicación Cardano ni una base de datos con un optimizador incorporado. Principio: cooperar no significa renunciar a la autonomía.

Leer primero `spec/GF-ARQ-002.md`, `spec/GF-ECON-001.md`, `spec/GF-ECON-002.md` y la especificación del perfil/capacidad intervenida. GF-ARQ-002 reemplaza prospectivamente la prioridad de GF-ARQ-001, no sus evidencias históricas. El README orienta; los contratos e invariantes gobiernan. Si hay divergencia, explicitarla y resolverla contra el contrato; no cambiar silenciosamente la especificación para hacer pasar una prueba.

Base acreditada: CORE-12A cerrado funcionalmente y CORE-12B cerrado experimentalmente en `55acbf1cb701d1e6eeaa283c1c1223d98f22c136`. CORE-12C integra la aplicación y el despliegue. CORE-13 debe evaluar la aceptación integral. No confundir un CI verde o una prueba experimental con producción.

## Fronteras de responsabilidad

- AE (`off-chain/allocation-engine/`): factibilidad, optimización y certificado verificable; no SQL, blockchain, autorización, custodia ni ejecución.
- GM (`off-chain/governance-model/`): elegibilidad, reglas y facultades económicas, vigencias y consentimiento; no invoca AE ni ejecuta transiciones, ni depende de una infraestructura.
- Contratos (`off-chain/economic-contracts/`): semántica versionada, cantidades, identidad, precondiciones, efectos, evidencia y rechazos; sin I/O ni un cuarto motor.
- SP (`off-chain/settlement-reference/`, `off-chain/settlement-postgres/` e `infra/financial-postgres/`): valida independientemente y ejecuta según el perfil, sin confiar en booleanos de GM ni en la interfaz.
- Aplicación (`off-chain/application/`, `off-chain/institutional-http/`, `off-chain/frontend-vue/`): coordina y presenta. No adquiere facultades por coordinar. Los adaptadores traducen particularidades de infraestructura; no diluyen los contratos.

Separar simulación hipotética (Reference, aun cuando persista) de ejecución contable institucional (PostgreSQL, operador de confianza). No convertir una en la otra por etiquetado, ni inferir transferencias externas o custodia independiente desde un registro SQL. Seleccionar el perfil explícitamente por proyecto; nunca cambiar garantías por fallback. Las variantes Cardano se conservan como investigación; el candidato 11B tiene cierre físico negativo, no se despliega ni condiciona el arranque institucional.

## Invariantes que no se negocian

Conservar `dual-adaptive/v2`, acuerdo 1:N compromisos con límites acumulados, contabilidad dual exacta y reconocimiento histórico, obligaciones conjuntas explícitas, versiones causales, vencimientos independientes, consentimiento y autoridad vigentes, conservación y recuperación. Atomic (hasta 16 líneas) y Partitionable (hasta 256 líneas de manifiesto) son modalidades contractuales explícitas; no hay partición automática para ocultar limitaciones. No modificar el núcleo cerrado salvo defecto material demostrado y auditado. No introducir DAO, préstamos, reputación u otros modelos ajenos al alcance.

Identidad institucional, organización, membresía, workspace, proyecto, participante y facultad no son sinónimos. Modelo A: operador confiable, roles y pools de mínimo privilegio, RLS ENABLE/FORCE, consultas parametrizadas, transacciones acotadas y fallo cerrado. Las revocaciones efectivas se serializan con autorización definitiva de escritura; no sostener locks durante AE. No cachear autorización dinámica, no reintentar mutaciones automáticamente. Reconciliar el comando exacto con permiso vigente, descartar conexiones inciertas. `NotObserved` no equivale a ausencia definitiva. No enviar tokens, secretos, datos institucionales o wallets a logs, fixtures, frontend o ZIP.

## Desarrollo y verificación

- Preservar las migraciones publicadas. Cambios de esquema por migración aditiva y pruebas de upgrade, ACL, RLS, rollback y equivalencia. No instalar automáticamente sobre una base operativa. El preflight y la verificación de arranque real deben corresponder al catálogo instalado.
- Usar los lockfiles existentes; Vue y el driver PostgreSQL se gestionan con pnpm. No introducir dependencias ni una nueva herramienta de paquetes sin justificación. Node 24.16.0 es la versión de las campañas recientes. Los comandos históricos npm/Cardano no definen la aplicación institucional.
- Ejecutar pruebas por archivo o capacidad, en bloques independientes; detenerse ante un fallo. No repetir campañas acreditadas si los caminos pertinentes no cambiaron. El `just test` agregado incluye material histórico y no es el único criterio de aceptación. Guardar logs exactos con UTC, EXIT_CODE real, SHA-256 y procedencia; conservar también los negativos. No afirmar ejecución que no ocurrió.
- Auditar arquitectura, contratos, seguridad, fan-out externo e interno, costo SQL (índices, cardinalidad, filas, N+1 y planes), latencias p95/p99 y degradación pública, concurrencia (locks, contención, reintentos), complejidad temporal/espacial y recursos. No sumar tiempos inclusivos ni confundir sentencias anidadas con viajes de red. Diferenciar evidencia local, carga experimental y SLO productivo.
- Mantener un máximo de tres bloques coherentes por punto del roadmap; evitar subdivisiones recursivas. Priorizar capacidades de usuario completas. No reabrir optimizaciones sin evidencia de un riesgo o defecto material.
- Documentación en español. Commits pequeños y lógicamente delimitados; staging por rutas explícitas, comprobación de hashes y `git diff --check`. No reescribir historia ni force push. Push sólo cuando corresponda a una decisión explícita de la responsable. Los ZIP delta contienen rutas relativas y únicamente archivos nuevos o modificados; la responsable los copia manualmente sobre el proyecto. Nunca incluir `.git`, dependencias, secretos ni configuraciones privadas.

## Código histórico y conservación

El blueprint CIP-57 es un contrato técnico de la línea Cardano, no el contrato económico universal. Conservar los ABI y verificadores históricos cuando se trabaje en esa línea, sin regenerar ni desplegar indiscriminadamente. No activar proveedores de red por ausencia de configuración en flujos institucionales. Los archivos `.env` reales se ignoran, también en la raíz. Los ejemplos no contienen secretos.

No mover sondas, fixtures ni evidencias referenciadas por manifiestos o verificadores activos sin inventario de dependencias y prueba de restauración. Consultar `spec/GF-REPO-001.md`. Preservar Git, rutas originales e identidad de evidencias; separar código histórico de rutas activas de producto durante la consolidación, no borrar investigación.

`CLAUDE.md` remite a este archivo. Mantener esta guía alineada con decisiones aprobadas y especificaciones vigentes, no con la plantilla de origen.
