# GF-ARQ-001 — Independencia tecnológica y conformidad multientorno

Fecha: 2026-12-14. Estado: requisito de alcance acordado; acreditación pendiente de las implementaciones. Complementa GF-ECON-001 y GF-ECON-002. No sustituye sus invariantes, modifica ABI históricos ni certifica capacidades futuras.

## RF-ARQ-001 — Requisito obligatorio de finalización

GrantFlow deberá disponer de SP-Reference, SP-PostgreSQL y SP-Cardano funcionales, con conformidad semántica demostrada experimentalmente en un perfil contractual común, explícito y versionado. AE y GM permanecerán independientes de la infraestructura financiera. Una aplicación común permitirá seleccionar el perfil por proyecto. Cardano no es una extensión opcional: se posterga su integración para evitar que restricciones físicas condicionen la definición del protocolo.

SP-Reference es el modelo ejecutable hipotético; SP-PostgreSQL registra y ejecuta transiciones financieras institucionales conforme a sus evidencias; SP-Cardano materializa derechos sobre activos nativos. La persistencia de simulaciones en PostgreSQL no constituye SP-PostgreSQL financiero. La atomicidad SQL no acredita por sí sola custodia ni una transferencia externa. Las pruebas en preprod no acreditan ejecución con capital real de producción. Ninguna modalidad hipotética se promueve a efectiva por editar una etiqueta.

## Criterio de aceptación

1. Definir antes de implementar los adaptadores el perfil compartido, capacidades obligatorias, cantidades, unidades, reglas, reloj, evidencia, identidad, atomicidad y casos esperados. No reducirlo retrospectivamente para esconder un fallo. El perfil nominal actual es un punto de partida, no certificación del perfil común final. Conservar los requisitos objetivo de contabilidad dual, recuperación independiente, autorizaciones y límites acumulados de ECON-001/002. Si hay extensiones no compartidas, declararlas y probarlas separadamente.
2. Ejecutar escenarios positivos y adversariales sobre las tres implementaciones, incluidas aportes, restricciones, liquidaciones, revisiones, recuperación, cierre, rechazos y replay según el perfil. Comparar efectos normalizados, no hashes físicos. Diferenciar propuesta, registro, confirmación y liquidación efectiva. Vincular identificadores, unidades y cantidades mediante correspondencias verificables; no redondear para forzar equivalencia.
3. Verificar invariantes independientemente de SP-Reference. La referencia no es un oráculo infalible. La comparación exige estados intermedios y finales, derechos, destinatarios, límites consumidos, vigencias, históricos y efectos de rechazos, no solo igualdad de totales.
4. Conservar casos no soportados y límites físicos como resultados negativos explícitos; no etiquetarlos como éxito. Las capacidades obligatorias no se satisfacen únicamente documentando que no se pudieron implementar.
5. Acreditar fronteras de AE/GM y elección del perfil por proyecto sin migración implícita de fondos. Comparar latencia de aceptación, confirmación y finalidad por separado; fan-out, SQL, locks, UTxO, comisiones, ExUnits, costos operativos, recuperación y modelos de confianza. Publicar condiciones experimentales y resultados reproducibles, distinguiendo simulación, red de ensayo y ejecución efectiva.

## Roadmap (sustituye únicamente la secuencia de desarrollo de ECON-002 §9)

| Hito | Alcance |
|---|---|
| CORE-01 a 07 | Núcleo, referencia nominal hipotética y simulador; cierre acotado. |
| CORE-08 | Persistencia durable de simulaciones y proyectos propios; no ejecución financiera efectiva. |
| CORE-09 | Contratos ejecutables de conformidad y verificadores independientes; comenzar su diseño antes de los adaptadores. |
| CORE-10 | SP-PostgreSQL financiero. |
| CORE-11 | SP-Cardano, incluyendo redistribución, autenticación, custodia, liquidación y recuperación. |
| CORE-12 | Integración multitecnológica. |
| CORE-13 | Evaluación comparativa. |

La numeración organiza el trabajo, no representa porcentajes ni certificación. Los tres entornos y la evaluación son obligatorios. Preservar íntegramente los validadores Aiken, evidencias preprod, variantes, pruebas adversariales, contabilidad dual y controles físicos negativos de Cardano; reutilizar después de verificar correspondencia contractual. No repetir investigación histórica sin una pregunta nueva o necesidad de regresión.
