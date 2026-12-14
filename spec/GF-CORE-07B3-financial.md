# GF-CORE-07B3 — Formularios económicos Vue

## Alcance

Perfil exclusivamente hipotético `nominal-absolute/v1`. Se habilitan las vistas de necesidades, acuerdos y compromisos. No se modifica AE, GM, SP, Project Workflow, Scenario Lab, servidor HTTP, dependencias ni lockfile. No se incorporan nuevas reglas económicas ni facultades efectivas.

## Contratos de interfaz

- `inspect` devuelve la instantánea agrupada. El cliente conserva sus versiones, identificadores, históricos y vigencias. No se consulta por fila.
- Los formularios de escritura admiten únicamente `ARS-centavo`. Los importes se ingresan en pesos sin separadores de miles, con coma o punto decimal y hasta dos decimales; se convierten mediante BigInt. El tiempo es un entero hipotético, no una fecha civil. El backend valida límites, vigencias, identidad y todas las condiciones económicas.
- La constitución exige declaración hipotética explícita del aporte, identifica el acuerdo, su versión y evidencia, financiador y titular de devolución. La operación no reserva ni liquida capital. `CommitFunds` se valida al aplicar.
- La valoración y la autorización son comandos separados. La nueva versión conserva vencimiento, y la autorización se vincula a la valoración vigente. Las revisiones no modifican los históricos. Se señala una autorización vinculada a una valoración anterior sin inferir autorización efectiva.
- La revisión de un acuerdo permite cambiar máximos y añadir categorías/necesidades existentes, no eliminar históricos ni crear necesidades. Se conservan consumos por ámbito. Los residuales de lectura se muestran nominalmente, no como capacidad de gasto certificada.
- Preparar una revisión no aplica efectos. El servidor devuelve la huella, el bundle y las partes requeridas. La propuesta se congela en la vista de confirmación; se exige confirmación individual. Para acuerdos, el usuario introduce representante y facultad según la política de apertura (no expuesta por `inspect`). El ejemplo tiene `uni / rep-uni / g1` y `partner / rep-partner / g2`. Se utilizan evidencias hipotéticas de vigencia [at, at+1), validadas por GM y SP. No se presupone autenticación.
- `apply` utiliza la cabeza del escenario observado y el comando preparado. Se invalida la vista local antes de escribir; tras éxito se consulta nuevamente una vez. Ante rechazo o resultado incierto, actualizar catálogo; no reintentar ni rebasar automáticamente. Cada cambio de instantánea descarta la preparación previa.

## Pruebas y límites

Batería específica `off-chain/tests/gf-core07b3-financial.test.mjs`, ejecutada con Node 22.16.0 y type stripping: 11 pruebas aprobadas. Chequeo TypeScript estricto de los tres módulos de transporte realizado. No se ejecutan baterías históricas. El entorno de preparación no dispone de pnpm ni Vue instalado; chequeo de SFC, compilación y aceptación visual se deben acreditar localmente. No se afirma regresión integral de las baterías anteriores. Sin cambios de infraestructura, SQL ni nuevas dependencias. p95/p99 pendientes. No se acredita control multiusuario persistente, seguridad de producción ni contabilidad dual no nominal.

## Aceptación visual

Crear ejemplo desde cero, elegir Compromisos, acuerdo A, ingresar `3000000`, mantener titular `uni`, instante 0 y vencimiento 100, declarar hipótesis y constituir. El resumen debe mostrar C=S=300000000 centavos, D=R=0, demanda=1000000000 y una operación. Revisar una valoración y renovar la autorización por separado; comprobar que los totales financieros se conservan. Para probar una ampliación del acuerdo A, agregar categoría `infra` y necesidad `Infraestructura` con sus máximos explícitos; preparar, inspeccionar todos los ámbitos y declarar las dos evidencias hipotéticas según la política del ejemplo. Exportar antes de detener el proceso. Las operaciones de simulación/liquidación, comparación y cierre en Vue se habilitarán en incrementos posteriores.
