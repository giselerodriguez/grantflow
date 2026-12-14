# GF-CORE-05 — Integración reutilizable de aplicación

## Alcance y límites

`hypothetical-project-workflow/v1` coordina el perfil `nominal-absolute/v1`. No modifica AE, GM, SP ni la proyección de 03D. No añade reglas económicas, firmas, pagos efectivos, SQL, frontend ni persistencia. La API trabaja con objetos planos de datos y el estado privado de Reference; no es un sandbox para JavaScript hostil. Las facultades, ingresos y consentimientos son hipótesis, no autenticación. No se admiten importaciones de estado financiero arbitrario.

## API

- `openHypotheticalProject(genesis)`: apertura por SP; no emite hipótesis automáticamente.
- `prepareProjectAllocation(state,{at,orderId,selection})`: lectura de la cabeza privada, proyección GM–AE al instante explícito (no anterior al de la cabeza), certificado verificado por 03D, construcción de orden atómica con destinatarios derivados del estado y preparación independiente por SP. No avanza tiempo, reserva ni desembolsa. `PreparedAllocation` entrega `plan`, `order`, `prepared`; `NoAllocation` devuelve el diagnóstico sin orden. `SettlementRejected` conserva diagnóstico y motivo sin orden ejecutable. Los estados matemáticos no óptimos se conservan. En discrepancia de total, `ConformanceMismatch` sin propuesta. Nunca transforma evidencia hipotética en autorización efectiva.
- `prepareProjectRevision(state,command)`: preparación por SP y contraste de semántica compartida con GM. Para acuerdos contrasta huella, bundle y partes; para necesidad, consistencia de la transición de valoración/autorización. No confunde los controles adicionales de SP con discrepancias. No emite consentimiento.
- `prepareProjectClosing(state,command)`: preparación por SP.
- `applyProjectOperation(state,operation)`: sobre exacto `{kind,command}` para `CommitFunds`, `RetireCommitment`, `FinishClosing`; `{kind,command,evidence}` para `Settlement`, `Revision`, `BeginClosing`. El comando conserva la ABI pública de SP. Revisiones vuelven a contrastar GM (también consentimiento de acuerdos) antes de aplicar por SP. El resto delega validación independiente en SP; admite órdenes manuales factibles sin exigir optimalidad. No rebase automático ni selección automática de cabeza. Resultado `Applied` con sucesor privado o rechazo sin sucesor.
- `inspectProject(state)`: copia de instantánea, origen declarado, totales, demanda residual, exceso histórico, compromisos vivos, versiones de contratos utilizados. La copia no puede modificar el estado privado. No promete reconstrucción persistente.
- `VERSIONS`: mapa inmutable de versiones utilizadas. No sustituye huellas de código ni registra aún una campaña de simulación.

## Conformidad y evidencia

La nueva suite acredita cuatro vectores 8/10/0/2 M y el recorrido O1–revisiones–O2–retiros–cierre utilizando la API. Ramas inmutables conservan el origen y sus saldos. Se verifican 48 instancias de admisión individual y 36 agregadas de dos compromisos mediante GM, SP y un resultado esperado independiente; nueve casos de revisión de valoración/autorización y cuatro de revisión de acuerdo, además de controles de diferencia deliberada (evidencia histórica y ausencia de política previa). No se afirma equivalencia formal de los predicados. Las evidencias se construyen sólo en los fixtures de prueba, no en la aplicación. El recorrido concluye C=12 M, D=10 M, R=2 M, S=0 y déficit 1 M; las transferencias son únicamente hipotéticas.

## Criterios técnicos

Sin I/O externo. No SQL, no locks; el estado inmutable no sustituye una cabeza persistente exclusiva. La proyección mantiene sus presupuestos; el mapeo de destinatarios usa un mapa local, sin producto cartesiano. Se realizan copias de instantánea y validaciones adicionales antes de la aplicación; los costos acumulados de historial y retiros de SP no se corrigen aquí. No se mide p95/p99. No se ejecutan baterías históricas para cerrar este incremento; el manifiesto vincula las fuentes y evidencias preservadas. La modularización interna de SP y nuevas campañas de conformidad se harán cuando se justifiquen por riesgo o mantenimiento, no como prerrequisito automático.

## Pendientes

CORE-06: identificar escenarios, conservar hipótesis y comandos, reconstruir con versiones/huellas verificadas, comparar resultados y mantener separación entre ramas. No hay todavía persistencia ni reproducción de escenarios serializados. Fórmulas automáticas, exigibilidad, contabilidad dual, incorporación dinámica y ampliación de compromisos, autenticación efectiva y adaptadores productivos quedan fuera de este corte. El caso de aceptación integral no está cerrado en su totalidad: paso 10 (comparación reproducible de escenarios) sigue pendiente.
