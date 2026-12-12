# GF-CON-005 — Evaluación y cierre de concurrencia offline

Estado: cierre de la etapa offline CON-001–004; experimentos de red R1/R2 pendientes. Se difieren hasta la próxima campaña controlada de SP, junto con recuperación y cierre cuando sea técnicamente compatible. No se autoriza ningún envío mediante este documento.

## Alcance y trazabilidad

Consolidación de los informes existentes. No se repiten las pruebas ni se modifican los resultados originales. Los SHA-256 de los cuatro documentos se recalcularon sobre sus ZIP de entrega:

| Informe | SHA-256 |
|---|---|
| GF-CON-001.md | `3370b8341759ec6297d53aa95786182b9843903a3dca3d33f99ba6f2324a906f` |
| GF-CON-002.md | `fc2f95d6b358283d42d814930994675cb661366dc571d2884bfe745d21ba26b7` |
| GF-CON-003.md | `d152dd0fe1d5da6bbb624ced6ce405562a1eb2f18348253f36e1e7e858cc73b8` |
| GF-CON-004.md | `dfde368055bd7b4dffd32e2fd155ff53f5674d1e613471fc0658a38a0dcc8aa2` |

El SHA-256 del sweep histórico P9-C se verificó nuevamente en el ZIP de traspaso: `420cbfec75eee92f5cdee44e400cedde8f8662eb37455042b270cedd6d7940c4`. No se realizaron nuevas consultas a Cardano. Las aprobaciones de CI fueron informadas por la desarrolladora; este cierre no consulta los logs remotos ni los interpreta como auditoría de producción.

## Evidencia y dictamen por unidad

| Unidad | Resultado previo documentado | Alcance |
|---|---|---|
| CON-001 | 14/14 pruebas; 666 pares históricos; 111/111 conjuntos contrastados contra CBOR | Huella física y conflictos direccionales; análisis offline |
| CON-002 | 14/14 pruebas; ocho procesos locales, un ganador; SIGKILL | Exclusión por orden en filesystem local, no coordinación distribuida |
| CON-003 | 12/12 pruebas; 4/4 integraciones simuladas | Coherencia de inclusión en P9-B; H-08-B-01 reproducido |
| CON-004 | 19/19 pruebas | Intercalaciones y oráculo financiero simplificado |

Total derivado: 59 pruebas focalizadas documentadas en cuatro archivos distintos. Los cuatro controles de integración simulada de CON-003 y las comparaciones de artefactos no se suman como pruebas unitarias. No son nuevas ejecuciones de CON-005.

## Conclusiones

1. La independencia económica no implica independencia física. Compromisos y necesidades disjuntos pueden competir por un predecesor del registro o por fondeo. P9-C no permite aislar esos factores: sus 37 definiciones comparten identidad de orden, predecesor y fondeo.
2. La lectura compartida no consume PROJECT. El consumo de una versión por registro de compromiso o futuro cierre puede invalidar referencias pendientes; el orden de ejecución importa. El colateral compartido es un riesgo condicional, no un doble gasto normal por sí solo.
3. Renovar referencias no autoriza una operación ni garantiza su capacidad residual. Revalidar límites, contenido, elegibilidad, autoridad e identidad antes de construir un nuevo candidato. No dividir una orden atómica por conveniencia de scheduling.
4. El journal local protege un intento previo por ámbito económico. Un timeout, ausencia de indexación o marcador incompleto no habilita reenvío. Debe conservarse el hash original y buscar el recibo autenticado. No se afirma exactly-once distribuido ni disponibilidad: la liberación segura sigue pendiente y los drivers históricos no se migraron.
5. H-08-B-01 demuestra una discrepancia observada, no su causa. La corrección P9-B añade coherencia de inclusión y una segunda lectura. No demuestra finalidad ni una instantánea atómica; tampoco se generalizó a todos los drivers.
6. La contención no es transitiva en el modelo ensayado. No se justifica imponer un lock global ni construir un scheduler en esta etapa. La exclusión local por orden y la validación on-chain cumplen responsabilidades distintas.

## Auditoría transversal

| Criterio | Dictamen y límite |
|---|---|
| Arquitectura y sintaxis | Auxiliares separados de AE, GM y lógica financiera; sin nuevas dependencias externas. No se certifica la arquitectura productiva completa. |
| Contratos | SP-I01–SP-I10 sin cambios. Los oráculos sólo cubren un subconjunto y no sustituyen el validador. |
| Seguridad | Exclusión local previa al envío y coherencia de inclusión en el alcance implementado; sin prueba distribuida, finalidad o recuperación terminal general. |
| Fan-out | Analizador y oráculos: cero consultas externas. Journal: dos fsync en el camino exitoso. CON-003: una lectura adicional por ronda inicialmente satisfactoria; pueden necesitarse más rondas. |
| SQL | No aplica; no se infiere costo interno del indexador. |
| Latencia | Sin p95/p99 de servicio, throughput ni medición del costo fsync. Polling de 5 s y plazo blando del driver no son un SLO. |
| Concurrencia | Exclusión por orden en un filesystem local; sin coordinación global nueva. Los conflictos del ledger todavía no fueron medidos. |
| Complejidad | Analizador O(n+m) esperado por par en tiempo y espacio; k(k-1)/2 pares sólo para barrido experimental. No usar el barrido cuadrático como coordinador productivo por defecto. |

## Pendientes de red y condiciones de ejecución

Se mantienen R1 y R2 de CON-004, sin redefinir sus criterios de aislamiento. R1: dos órdenes distintas, estados financieros, predecesores, fondeo y colateral disjuntos, con raíz/script compartidos en lectura. R2: estados financieros disjuntos y predecesor común, con fondeo y colateral separados. Antes de ejecutar, preflight de lectura, comprobación de versión del validador y política, evidencia de disponibilidad y autorización explícita. Conservar intentos, respuestas, recibos y efectos financieros; nunca reenviar automáticamente. Si no se puede aislar el caso, registrarlo como no realizable. Si se cambia el validador para cierre, no mezclar resultados ni suponer que los UTxOs históricos pueden gastarse con el nuevo script. No reiniciar Yaci, crear otro proyecto ni enviar transacciones por este cierre.

Otros pendientes: política de profundidad y reorganización, recuperación terminal de intentos inciertos, integración del journal en futuros drivers, conciliación cuando estados posteriores consumen salidas, contención del contador de cierre, experimentos de red y mediciones de servicio. No se declaran aprobados por el presente informe.

## Puerta de salida y siguiente etapa

PASS documental para el alcance offline reportado; validación de concurrencia sobre ledger pendiente. Se puede avanzar con recuperación y cierre financiero sin afirmar que se completó esa validación. No hay modificaciones de código, contratos, blueprint, lockfiles ni evidencias en CON-005.

Siguiente unidad propuesta: GF-CLOSE-001, diseño de transiciones. Las especificaciones existentes `spec/settlement-protocol.md` (§ operaciones, SP-I07, SP-I09) y `spec/cardano-architecture.md` (§9) ya establecen el punto de partida: `beginClosing` autorizado, `refund` íntegro al titular sin veto adicional, retiro terminal de compromisos con S=0 y actualización autenticada del contador, `finishClosing` con contador cero sin firma discrecional nueva. El contador no mide principal ni puede sustituirse por una enumeración del indexador. El retiro y la devolución del depósito técnico deben distinguirse del remanente financiero. La limpieza de necesidades y de otros estados técnicos requiere definición explícita; no asumirla resuelta por la fase Closed. El modelo actual de acciones Aiken todavía no implementa estas transiciones. Revisar la autoridad de cierre y el destino de depósitos conforme a los acuerdos existentes, la prueba inductiva del contador, las ramas mint/spend y los efectos de cambiar el hash del script antes de implementar. Preservar el blueprint y los proyectos experimentales históricos.
