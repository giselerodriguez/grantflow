# GF-CORE-12A — Cierre funcional y congelamiento

Fecha: 16 de diciembre de 2026. Base de implementación acreditada: `e7ce69f6d420d92f31d4c4e84de8b75557bbfa42`.

**Estado: CLOSED_FUNCTIONAL_PROFILE — no aceptación productiva.** La aceptación del alcance y la política de congelamiento fueron expresadas por la responsable del proyecto después de la campaña final. Este documento complementa, no reescribe, `GF-CORE-12A-conformidad-perfil-comun.md`, cuyo estado corresponde al momento de entrega. Se conserva el historial de candidatos y evidencias.

## Evidencia

- 69 pruebas Node y 63 grupos SQL acumulados por entrega, sin sumar regresiones repetidas. Último incremento: 3/3 Node, 6/6 grupos PostgreSQL 17.12, EXIT_CODE=0 en ambos.
- 6 checkpoints de 10 magnitudes en una trayectoria común, confrontados con resultados esperados independientes. No es una demostración exhaustiva de equivalencia universal.
- `spec/acceptance/runs/GF-CORE-12A-common-profile-node-20261216T121352Z.txt`: SHA-256 `a0aac6120b07f3d93d5f77a48c0954ca313c08b0138ebb2c5e7eacbd51ea3913`.
- `spec/acceptance/runs/GF-CORE-12A-common-profile-sql-20261216T121359Z.txt`: SHA-256 `b0638bfddfef0544613be07e4cd1be81fb2d518db6a5c25958b8cb2f17d69f16`.
- Commit informado y archivo Git del repositorio con la misma identidad. CI Off-chain #81 exitoso según captura aportada; no incluía estas suites económicas ni SQL. El nuevo workflow independiente `economic.yml` incorpora su ejecución por archivo; su resultado remoto sigue pendiente.
- Cardinalidad real de 8192 mandatos acreditada; las pruebas de cabeza y saturación usaron contadores inyectados. No se afirma haber ejecutado esas cantidades de transiciones.

## Política de evolución

Se congela funcionalmente `dual-adaptive/v2` durante CORE-12B y CORE-12C. Sólo se admiten defectos, vulnerabilidades, divergencias contractuales, integración demostrada, refactorización semánticamente conservadora y optimización sustentada por evidencia. No se añaden capacidades por iniciativa del desarrollador. Cualquier cambio genuino de contrato requiere decisión y versión explícitas. Se preservan invariantes, interfaces históricas necesarias para reproducibilidad y pruebas anteriores. No se alteran migraciones aplicadas.

Se mantienen las delimitaciones de la sección 2 del documento candidato: representación acotada, grupos indivisibles explícitos y fijos desde génesis, Atomic/Partitionable según perfil, selección explícita sin optimalidad combinatoria global, simulación Reference y registro contable PostgreSQL bajo operador confiable. Se difieren multimoneda simultánea, sucesión de titularidades, subdelegación, optimización multiobjetivo y nuevas infraestructuras. Cardano permanece como investigación archivada, no acreditada. RF-ARQ-002 todavía no está completo.

## Transición a CORE-12B

Tres incrementos, sin subdivisión recursiva: 1) seguridad e identidad institucional; 2) integración y operación; 3) eficiencia y endurecimiento. Los commits de trabajo no son nuevos hitos. Mantener separados AE, GM, SP y autorización institucional. No eliminar evidencias ni permitir replay para controlar almacenamiento. Las cuotas de pendientes no limitan el crecimiento histórico; medir y definir política operativa compatible con revocación y recuperación. Resolver ubicación de aritmética pura y nomenclatura de activo conservando contratos y reproducibilidad. Medir fan-out, planes y filas SQL, p95/p99, locks y contención, reintentos, crecimiento temporal y espacial. No se declara producción por este cierre.
