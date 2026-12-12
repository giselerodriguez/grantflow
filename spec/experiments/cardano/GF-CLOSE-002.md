# GF-CLOSE-002 — Inicio autorizado del cierre

Estado: implementación experimental propuesta; compilación y pruebas Aiken pendientes en WSL/CI. Base: CLOSE-001, SP-I04/I08/I09/I10 y arquitectura Cardano §9.

## Contrato

`BeginClosing` se añade al final de ProjectSpendAction (índice esperado 4; comprobar CIP-57 al compilar). No se modifica ProjectMintAction, ProjectState, la firma del validador ni los constructores anteriores. El perfil nuevo utiliza opener como autoridad de inicio, acordada al abrir; el hash documental no demuestra sus cláusulas. No cambia la autoridad del GM abstracto. No se libera principal ni depósito y no se permite reabrir.

El handler autentica la raíz Open con el predicado `valid_root` existente. Exige firma del opener, un único input protegido (la raíz propia), un único redeemer correspondiente, mint cero y ausencia de certificados, retiros, votos y propuestas. Se permite fondeo con claves y sin activos de la política propia. La única salida con activos de esa política debe preservar dirección completa, valor, datum (excepto fase Closing) y ausencia de reference script. Referencias de lectura y outputs de cambio ordinarios no se prohíben. No se impone política nueva de tesorería de Cardano, tiempo o finalidad. La conservación global y la unicidad de entradas son además exigencias del ledger.

Se conserva `valid_root` sin extraer aún un predicado independiente de fase: evita tocar rutas históricas hasta que refund lo necesite. Es una decisión incremental, no un cambio del diseño de cierre. No se modifican validadores de registro o liquidación, que siguen exigiendo Open donde corresponde.

## Pruebas previstas

30 casos de handler: positivos (contador cero/positivo y orden de outputs) y adversariales (firma, fase, contador, acuerdo, perfil, autenticación, referencia sola, composición, mint, redeemer y sucesor). Los contextos sintéticos no sustituyen fase 1, CBOR, firmas efectivas ni pruebas de composición real. Ejecutar `aiken check --deny -m 'project_closure_test.{}'`. CI ejecuta la regresión. Las pruebas adicionales de certificados, retiros y gobernanza se podrán ampliar con los tipos específicos de stdlib cuando se integre el ciclo.

## Auditoría de alcance

- Arquitectura: handler dedicado, sin dependencia de AE/GM/off-chain. Contrato de integración por blueprint.
- Seguridad: autenticación por NFT, valor y datum exactos; no se permite mint ajeno, composición con otro script ni doble raíz. La firma habilita cambiar fase, no transferir fondos.
- Fan-out: una entrada de protocolo, un sucesor; sin consultas externas en el validador. SQL: no aplica.
- Complejidad: recorridos de inputs y outputs, costo dependiente de activos por valor; no enumera estados del proyecto. No se midieron ExUnits ni latencia.
- Concurrencia: consume PROJECT; una liquidación con referencia anterior queda obsoleta si el cierre se aplica primero. No se introducen locks ni garantías de orden del mempool.
- Validación efectuada en esta entrega: revisión estática del diff, constructores, imports y forma de Transaction/Address de stdlib v4.0.0, integridad del ZIP. No hay Aiken en el entorno de análisis y no se pudo descargar. No se han ejecutado los tests ni verificado el formato con el compilador. No se cambió el blueprint histórico, no se enviaron transacciones.

**Bloqueo de despliegue:** no usar esta versión con fondos: todavía no incorpora refund, retireCommitment ni finishClosing. El cambio de código implica una nueva identidad de script; no recupera estados históricos. Verificar el CI antes de seguir.
