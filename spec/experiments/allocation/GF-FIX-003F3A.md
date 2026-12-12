# GF-FIX-003F3A — Máximo acumulado de autorización por necesidad

Estado: composición pura experimental; sin ABI activo ni autorización de despliegue.
Base: repositorio entregado en `grantflow-main(4).zip` (4356d1c44a3a2033099b5169a513df281c089a66) más F1, F2A y F2B. No se presupone una nueva compilación Aiken de F2B por el mero avance de la conversación.

## Problema y decisión

F1 y F2 reciben `authorizedResidual` como un dato de planificación. Repetir ese residual después de un pago permitiría reutilizar capacidad si el futuro handler no lo deriva de un estado auténtico y persistente. Se adopta para el perfil experimental un máximo acumulado vitalicio por necesidad, no un crédito renovable por versión ni una autorización global agregada de proyecto. La autorización puntual de cada orden permanece independiente: el máximo no sustituye su consentimiento ni las condiciones de GM.

Cada necesidad dual tendrá en su futuro datum autenticado (mismo NFT y mismo UTxO que el reconocimiento histórico) un `NeedAuthorization` con política de proyecto, clave permanente de obligación, versión positiva uint64, máximo absoluto uint256 en cuantos, hash de evidencia de 32 bytes y ventana temporal. No hay contador adicional: `paid` de `DualNeed` registra todo reconocimiento histórico bajo el perfil dual; todo crédito debe consumir esa capacidad. No se admite migrar historiales de otro perfil sin un contrato específico.

Para máximo vigente A y reconocimiento acumulado P: `R = max(0, A-P)`. El consumo de un lote con incremento positivo d exige `d <= R`. Al pagar se conserva la autorización exacta y `P'=P+d`; el residual derivado es `R'=R-d`. Una revisión legítima cambia A, versión (+1), evidencia y/o ventana, no P ni identidad. Ejemplo A=100, P=70: R=30. Reducción A=50: R=0; ampliación A=200: R=130. No se crean devoluciones, capital ni capacidad retroactiva. El módulo de revisión devuelve sólo el nuevo registro; todavía falta el handler que exija la conservación exacta de necesidad y depósito durante esa transición.

Se mantienen independientes valoración y máximo, tasa y autorización, autorización acumulada y consentimiento de orden. No se introducen máximos globales repartibles entre necesidades: un eventual máximo compartido adicional debe tener su propio mecanismo de consumo, no duplicarse en estos registros. Los límites compartidos por acuerdo siguen aplicándose.

## Contrato implementado

- JS `dual-authorization.mjs`: valida forma y dominios, deriva residual, comprueba sucesión de versión, vincula versión/evidencia/ventana con el contexto común F1 y comprueba exhaustividad de autorizaciones de las necesidades observadas. `composeAuthorizedSettlement` verifica los residuales de F1 antes de llamar una vez a F2A; conserva el registro de autorización en cada sucesor afectado y comprueba el residual posterior.
- Aiken `dual_authorization.ak`: equivalente aritmético. `compose_authorized_effects` exige exactamente los estados autorizados tocados, en el mismo orden que `DualBatch.needs`; identidad, estado, depósito y residual deben coincidir. Comprueba ventana común, versión y evidencia, llama una vez a F2B y deriva los sucesores que mantienen la autorización anterior. `valid_authorized_effects` compara efectos completos.
- En este perfil, las necesidades de una instancia F1 deben pertenecer al mismo contexto común (versión/evidencia/ventana). No se afirma que todas las necesidades de un proyecto deban compartirlo. F1 observa un conjunto de planificación; una orden futura debe vincular únicamente sus ámbitos relevantes. JS verifica el contexto completo observado, Aiken sólo el lote tocado; no son contratos de entrada idénticos.
- No se cambia F1 ni F2; son bibliotecas preparatorias y no se deben invocar directamente desde un futuro handler sin el control de autorización. `NeedPosition.authorized_residual` sigue siendo una entrada de F2, pero la envoltura F3A la verifica contra la fuente de verdad. El hash de contexto F1 no sustituye el compromiso criptográfico de los datums completos.

## Contrato de integración F3 pendiente (fail closed)

La fuente de verdad deberá ser un UTxO auténtico de necesidad consumido, no un registro libre del redeemer. Autenticar dirección completa, política, NFT único y datum; garantizar emisión única inicial, sucesor único con NFT y valor exacto, sin alternativa de reinicio por alta/baja/reemisión. En revisión, autenticar facultades y versión del contexto, preservar identidad, P, valoración y depósito; en liquidación preservar autorización completa, identidad, valoración y depósito y comprobar P' derivado. No aceptar una referencia de necesidad en lugar de consumirla. Derivar las fechas del ledger y comprobar autoridad/reglas, proyecto Open, tasa/versiones, orden puntual autenticada con alcance/selección exactos, firmas, valores, mint/recibo y replay. Autenticar el contexto común vigente por mecanismo explícito; un hash de evidencia no prueba por sí solo la autorización individual. La composición pura no prueba ninguna de estas condiciones de procedencia.

El modelo eUTxO permite consumir el estado de necesidad y producir su sucesor; un doble consumo de la misma salida no puede confirmarse. Eso sólo protege el residual si se implementan la autenticación y las transiciones anteriores. No se promete ausencia integral de replay, migración, recuperación, ni existencia de UTxO. Referencia técnica consultada: https://developers.cardano.org/docs/developers/curriculum/smart-contracts/security/ y https://developers.cardano.org/docs/developers/curriculum/smart-contracts/datum-redeemer-context/.

## Costo y concurrencia

JS: un mapa de autorizaciones y un recorrido de las necesidades observadas, más el costo de F2A (que reproyecta una vez el snapshot). Aiken: dos recorridos emparejados de las necesidades afectadas (<=16) alrededor de F2B; cada comparación/validación usa campos y magnitudes acotadas. No hay lecturas de historial ni nuevas consultas REST/SQL, ni otro estado de escritura global. El futuro UTxO de necesidad ya es un recurso de contención; almacenar allí el máximo no añade otro input obligatorio. Un cambio del contexto común puede invalidar planes y afectar vigencia, aunque su lectura por referencia no consume un UTxO. La complejidad y costos de F2B se mantienen; coste de compilación y ExUnits adicionales no medidos. No cambia ningún validador activo.

## Evidencia de autoría y aceptación local

Node v22.16.0: 40 pruebas nuevas aprobadas (10 escenarios positivos de F2B, mutaciones de autorización y contexto, historial, segunda orden y 4096 combinaciones aritméticas); 637 regresiones de los diez archivos anteriores aprobadas, ejecutados por archivo. 20 pruebas Aiken escritas; no ejecutadas aquí. No se ejecutó Mesh, just ni se envió ninguna transacción. Los resultados positivos JS acreditan modelo puro, no equivalencia de ejecución Aiken ni ledger.

```sh
cd off-chain
node --test --test-reporter=spec experiments/tests/dual-authorization.test.mjs
cd ../on-chain
aiken check --deny -m 'grantflow/tests/dual_authorization_test.{}'
cd ..
just check-modular-publication
```

Confirmar también F2B si no se hizo: 61 pruebas del módulo `grantflow/tests/dual_settlement_vectors_test.{}`. El gate nominal debe conservar hashes/tamaños previos; no mide código dual aún no conectado. Siguiente: F3B autenticación de datums y valores; F3C autorización puntual, delegación y recibo (subdivisión provisional, sujeta a medición de compilación).
