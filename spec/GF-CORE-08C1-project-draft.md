# GF-CORE-08C1 — Contrato y preparación de proyectos propios

## Alcance

Une el contrato y su constructor puro (08C1/08C2 previstos inicialmente) en una unidad verificable. `off-chain/application/project-draft.mjs` adapta un borrador de datos planos a la génesis **existente** de SP-Reference, crea un handle temporal con `createScenario`, inspecciona y comprueba `exportScenario` antes de retornar. No escribe en el catálogo, no abre conexión a PostgreSQL, no toca HTTP ni Vue y no constituye capital ni autoridad efectiva. El código de las 19 fuentes que identifican el laboratorio sigue intacto. La interfaz de usuario se implementará después; la exposición durable sigue condicionada por las puertas de aceptación de 08B.

## Contrato de entrada `hypothetical-project-draft/v1`

Todos los objetos tienen forma cerrada y todos los campos son obligatorios. Los arrays son densos, sin propiedades adicionales. Se reciben objetos planos de datos, no objetos ejecutables ni proxies; el futuro límite de cuerpo HTTP se aplicará antes de parsear. La función no ofrece protección frente a código JS arbitrario dentro del proceso.

| Campo raíz | Contenido |
|---|---|
| `version` | Literal `hypothetical-project-draft/v1` |
| `metadata` | `{id,label}`: identidad visible y etiqueta de escenario |
| `scope` | `{scenarioId,projectId}`: identidad económica, distinta del ID visible del catálogo; el fork preserva el contexto |
| `denomination` | `{currencyId,unitId}`: moneda presupuestaria y unidad de cuenta nominal declaradas |
| `at` | Instante de génesis |
| `projectWindow` | `{validFrom,validUntil}` |
| `openerId` | Actor hipotético que abre el proyecto |
| `closingAuthorities` | IDs explícitos, no vacíos, únicos |
| `needs` | Lista de necesidades (forma abajo) |
| `agreements` | Lista de acuerdos (forma abajo) |
| `revisionPolicies` | Lista explícita de políticas de revisión de acuerdos; vacía si no se declaran |

Cada necesidad: `{needId,categoryId,beneficiaryId,recipientId,valuationAuthorityId,authorizationAuthorityId,coverage,valuation,authorization}`. `coverage` es `PARTIAL_ALLOWED` o `FULL_REQUIRED`; `valuation` contiene `{amount,window}`, `authorization` contiene `{limit,window}`. Cada `window` tiene `validFrom` y `validUntil`. Valoración inicial estrictamente positiva, autorización no negativa (cero significa sin capacidad autorizada). No se fuerza igualdad entre autorización y valoración ni se infiere un beneficiario desde el financiador.

Cada acuerdo: `{agreementId,funderId,totalLimit,window,categories,needs}`. Filas de categorías `{categoryId,limit}`, filas de necesidades `{needId,limit}`. Cada necesidad referenciada debe existir y pertenecer a una categoría incluida; la categoría de la fila se deriva de la necesidad, no se vuelve a pedir. Los máximos total, por categoría y por necesidad son independientes; no se impone suma/igualdad entre ellos. No se generan aportes ni límites implícitos. Los IDs de organizaciones/actores pueden repetirse en roles distintos; no existe un padrón de personas u organizaciones en esta génesis. Nombres descriptivos de organizaciones, registros de identidad o ACL requieren un contrato separado; no se aceptan campos que luego se perderían al exportar.

Cada política: `{agreementId,window,requiredParties,grants}`. Cada grant: `{partyId,actorId,window}`. Debe referenciar un acuerdo existente; el financiador debe figurar entre las partes requeridas y cada parte debe tener al menos un representante declarado. La vigencia de cada grant debe quedar dentro de la de su política; puede empezar después de la génesis. Los grants son hipótesis de representación para `ReviseAgreementLimits`, no consentimientos de revisión ni credenciales. No se crean políticas por defecto. El contrato actual no permite añadir nuevas necesidades/acuerdos ni cambiar su vigencia mediante revisión de límites; no se promete esa funcionalidad aquí. Una génesis vacía se permite explícitamente porque SP la admite; la UI deberá advertir sus consecuencias y no crearla accidentalmente.

## Representaciones y validación

* Importes e instantes: cadenas ASCII decimales canónicas sin signo, espacios, fracciones, exponente ni ceros a la izquierda (salvo `"0"`). Rango 0 a 2^256-1. Se convierten directamente a BigInt, nunca a Number. Son cantidades en la unidad declarada, no unidades mayores ni conversiones monetarias. `at` es un instante entero hipotético; no se presupone calendario. Los intervalos son [inicio,fin), las vigencias de génesis deben contener `at`, salvo los grants individuales. No hay conversiones ADA, tasas ni contabilidad dual. Los IDs respetan el contrato ASCII del núcleo, hasta 128 caracteres; etiqueta de catálogo 1–128 unidades UTF-16, sin espacios exteriores, controles ni sustitutos aislados.
* Se respetan los límites globales de SP (512 necesidades/acuerdos; 8192 categorías/relaciones agregadas; límites de representación del núcleo). Se verifican duplicados y referencias con Map/Set y se acotan arrays antes de recorrerlos. No hay comparación cartesiana. El laboratorio vuelve a imponer su codec, límites de bytes/nodos y validación semántica.
* Salida: perfil fijo `nominal-absolute/v1`, modalidad `Hypothetical`, proyecto Open, Q=p=q=1, asset sintético determinista derivado de moneda/unidad, identificador de origen hipotético derivado del contexto. Versiones iniciales 1, evidencia de hipótesis y evidencias iniciales generadas determinísticamente por posición con prefijos separados. El orden explícito de arrays forma parte de la identidad; no se reordena. Las cantidades pagadas/consumidas empiezan en cero. No se aceptan saldos, hashes, estado o modalidad efectiva del cliente.
* `prepareProjectDraft(draft)` retorna `PreparedGenesis` con `metadata`, `genesis`, `info` y `preview` (totales, demanda económica, conteos y bytes de archivo). No retorna un handle SP ni un acuse durable. La raíz y la cabeza provienen del laboratorio, no de una función nueva de hash de génesis. Rechazos `{status:'Rejected',path,reason,effectiveAuthorization:false}`; primera falla determinista, rutas `$...`. Errores de infraestructura/programación no se convierten en un rechazo de negocio. El resultado es una propuesta; debe reconstruirse desde el borrador confiable y validarse de nuevo al constituir un escenario, nunca confiar en una vista del cliente. La integración futura debe decidir cómo vincular revisión de borrador y acuse de creación.

## Verificación y costo

`node --test --test-reporter=spec off-chain/tests/gf-core08c1-draft.test.mjs`: diez pruebas dirigidas a precisión, ámbitos/roles, vencimientos, políticas, formas adversariales, límites agregados, identidad y reproducción, aporte, planificación, cierre y revisión con consentimiento explícito. No hay consultas SQL (fan-out 0) ni locks de DB. La construcción estructural es lineal en filas admitidas; la preparación hace validación, serialización, apertura y exportación en memoria. No es un benchmark, ni acredita p95/p99 o costos de un endpoint. El archivo de auditoría `GF-CORE-08C1-container-fixture-correction.txt` conserva una ejecución previa que falló por un fixture de revisión que modificaba `validFrom` del acuerdo, prohibido por el contrato vigente; se corrigió sólo el fixture. La ejecución final queda en `GF-CORE-08C1-container-unit.txt`. No se modifican AE/GM/SP, codec existente ni escritor; no se repiten suites históricas. Las fronteras acumuladas de append, seguridad por workspace, reconciliación real y rendimiento de 08B siguen pendientes.
