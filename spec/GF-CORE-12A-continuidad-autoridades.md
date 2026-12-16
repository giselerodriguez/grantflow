# GF-CORE-12A — Continuidad de autoridades económicas (candidato)

Estado: **IN_PROGRESS**. Base Git `d85f8151313717dbd81b0391602a44a8e0072eee`. Implementación de Reference, contrato común, GM, aplicación y SP-PostgreSQL preparada. No aceptación de producción. Continúa GF-ECON-001/002 y GF-ARQ-002 sin modificar los perfiles históricos ni hacer universal una restricción tecnológica.

## Semántica y alcance

El titular de una facultad es la identidad económica existente (organización o autoridad estable identificada al constituir el proyecto). Una persona física no debe confundirse con esa identidad. La asociación institucional entre principal, organización y capacidad `Consent` corresponde al modelo de autorización, no a AE ni a la custodia. Esta entrega no acredita por sí misma poderes legales de representación ni cambia ese modelo de confianza.

| Facultad | Objeto | Titular derivado del estado |
|---|---|---|
| ReviseRule | regla (incluye revisión de su base) | `rule.authorityId` |
| ReviseValuation | necesidad | `valuationAuthorityId` |
| ReviseAuthorization | necesidad | `authorizationAuthorityId` |
| ReviseRate | cotización | `rate.authorityId` |
| AuthorizeSettlement | necesidad | `authorizationAuthorityId` |

La quinta facultad es distinta de revisar el límite de gasto: autorizar una modificación de ese límite no habilita consentir una orden de liquidación. Los mandatos de acuerdo anteriores conservan su contrato; no se incorporan permisos de ejecución, configuración, custodia, aportes, retiro, cierre o administración institucional. No se transfiere la titularidad económica, ni se cambia la identidad de las contrapartes. La transferencia real entre titulares requeriría un contrato explícito de sucesión y tratamiento de obligaciones; no se introduce como consecuencia de sustituir un representante.

### Identidad y transición

Clave del estado vigente: (ámbito, proyecto, facultad, objeto). Se mantiene como máximo un representante por clave. El titular se deriva del estado, nunca de una elección libre del solicitante. La cota de 2.049 filas actuales deriva de 512 necesidades con tres facultades, 512 reglas y una cotización. No se crean filas para objetos inexistentes. No se permite subdelegación ni cambio de titular. La representación se introduce después de la constitución, con vía directa como estado inicial; no se amplía el esquema de génesis en este corte.

`ReviseAuthorityMandate` (otorgar, sustituir o renovar) y `RevokeAuthorityMandate` (retirar representación y restablecer la vía directa) llevan `targetId` y `after` con `faculty`, `holderId`, `representativeId` (identidad o null), `version`, `evidenceId`, `validFrom`, `validUntil`. Versión inicial 1, sucesor exacto, identidad de evidencia no reutilizable, intervalo semiabierto y contenido cerrado. El titular consiente la transición; no se exige la aceptación del representante saliente. No es suficiente ser ejecutor, configurador o representante de otra facultad. Una revocación exige un mandato anterior y representante no nulo; su sucesor es vía directa hasta el vencimiento de proyecto. El vencimiento de una delegación no reactiva automáticamente la vía directa. Titular y obligaciones permanecen inalterados. Sólo el reloj del proyecto/servidor admitido gobierna la efectividad.

### Efectos y evidencias

- Los consentimientos de operaciones se comprueban con los representantes efectivos de los objetos y facultades concretos. En liquidación se conservan los financiadores directos y las necesidades no delegadas, aun cuando compartan titular con una delegada. Una revisión de regla conserva los demás cotitulares exigidos por el acuerdo; una colisión de representante con otro cotitular se rechaza al ejecutar. No se altera el consentimiento de cierre ni la devolución legítima.
- La liquidación y cada hijo de Partitionable vinculan los mandatos pertinentes (incluido su sucesor directo tras revocación), no los de otros objetos/facultades. Las evidencias pendientes de liquidación no reviven por reotorgar el mismo actor. El estado de origen, identidad de orden, cantidades, versiones económicas y restricciones anteriores siguen exigidos. Las otras revisiones mantienen la cabeza exacta; el mandato no habilita rebase de sus evidencias. La vigencia cubre la ventana completa de liquidación; en revisión se comprueba el instante lógico y, en modo runtime, el aceptado.
- Los recibos conservan actor efectivo y mandato cuando corresponde, y las transiciones de representación conservan anterior y sucesor. La evidencia histórica no se modifica ni se purga. Reference es hipotético; PostgreSQL registra efectos institucionales, no acredita transferencia externa.
- Otorgar/sustituir usa las cotas vigentes de revisión de términos y evidencia. Revocar se clasifica separadamente como operación de ciclo de vida: no consume dichas cotas y se exceptúa **sólo para el sucesor** del límite técnico de cabeza 20.000. No exonera el resto de controles de alcance, reloj, identidad, permiso, evidencia o cabeza esperada. El registro de consentimiento sigue sujeto a la cota operativa de pendientes; saturación de esa cota es una deuda de disponibilidad, no una garantía de revocación incondicional. La frontera de cabeza general y cotas específicas permanecen para la conformidad final.

## Arquitectura, seguridad y costo

El módulo `economic-contracts/authority-mandates.mjs` contiene predicados y resolución pura; GM evalúa el sucesor sin otorgar autorización efectiva. SP-Reference revalida independientemente a partir de estado privado. SQL 014 revalida titular, mandato, versión, vigencia, actor, evidencia y capacidad `Consent` bajo el lock de proyecto. Se conservan las rutas encapsuladas de 010, los controles de reloj y la serialización de 008/009/012/013. No se altera AE ni se mantienen locks durante su cálculo. La lectura de planificación incluye mandatos de manera coherente en la misma observación. La tabla nueva es privada; lectura pública sólo mediante función autorizada. No se agregan privilegios de escritura a lectores/consenters ni un rol universal de administración.

No hay llamadas de red adicionales para planificar, registrar o aplicar; el listado de mandatos es una lectura independiente opcional. La PK por proyecto/facultad/objeto soporta búsquedas acotadas; la resolución de liquidación se agrupa por conjunto de líneas, no por consulta externa por actor. El consumidor agrupa los mandatos por actor antes del bucle de evidencias existente. Persisten la consulta de cada evidencia y su lock de grant preexistentes, la recomputación de binding y el lock por proyecto. No se acredita ausencia general de N+1 interno ni costo real: faltan EXPLAIN ANALYZE/BUFFERS, cardinalidades, filas examinadas, p95/p99, contención y carga concurrente representativa. El límite por objeto acota el estado actual; el historial crece con las transiciones, y la retención/cuotas de consentimiento son deudas operativas. Los actores existentes pueden representar múltiples roles expresamente consentidos; no se introduce una separación de funciones universal ajena al contrato.

## Aceptación dirigida

Node: 7 casos nuevos y 59 regresiones de CORE-12A por archivo (no contabilizadas nuevamente). PostgreSQL: siete grupos preparados: migración; titular y alcance; reglas/cotización/cotitulares; revocación y replay; Partitionable; carrera; frontera de cotas inyectadas y perfil histórico. La prueba de frontera no ejecuta veinte mil operaciones. SQL no ejecutado en el contenedor de autoría (no hay PostgreSQL/Docker). La gestión de representantes debe seguir siendo compatible con la serialización de revocaciones institucionales de CORE-12B; no se afirma que se haya resuelto la revocación/reotorgamiento de la credencial de login.

Limitaciones que requieren aceptación explícita: un representante por objeto/facultad, sin transferencia de titular, sin delegación transitiva, sin cambio de pertenencia a obligaciones conjuntas, sin representación nueva en génesis, sin motor general de permisos. Los titulares deben ser identidades institucionales estables con una vía autorizada de administración que no dependa de la persona saliente; ese requisito de incorporación/provisionamiento no se prueba con actores hipotéticos. Resta CORE-12A conformidad integral y resolución de cotas (incluida la asimetría de mandatos iniciales); no se declara cierre.
