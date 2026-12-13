# GF-AUTH-PROVENANCE — Procedencia condicional de la sonda

## Alcance y resultado que se puede acreditar

Se cierra la revisión lógica de las ramas de la sonda GF-AUTH R1, sin cambiar su ABI ni sus validadores. Se añade un explorador finito de una abstracción explícita. No es un verificador de UPLC, no extrae una semántica de Aiken ni acredita equivalencia formal entre el modelo y el programa. Las 65 pruebas unitarias y las 23 evaluaciones archivadas son evidencia complementaria, no se reejecutan. Se requiere el cierre local de GF-AUTH-TX con las nueve reclasificaciones auditadas y el exit 3 original conservado. El contrato completo de L13, L17 y Distributed-6 permanece pendiente. No se modifica GF-FIX-005A ni GF-FIX-005B-ARCH.

## Hipótesis del argumento

Para una política auténtica P, se supone que su hash compromete el programa aplicado con los destinos R y C y la semilla s, que el ledger resuelve inputs/referencias reales, no permite dobles consumos, verifica todos los propósitos efectivos y sus redeemers, conserva valor y exige testigos auténticos; se supone además que no hay colisiones relevantes de hashes. No se ha acreditado fase 1 con estos fixtures. La política de un tercero no puede emitir ni quemar activos de P. Los activos de políticas ajenas depositados en custodias compartidas no se consideran auténticos. El servicio off-chain deberá derivar P de un contexto fundacional autorizado; ese criterio de admisión no se implementa aquí.

## Invariante proyectado

Para cada P auténtica: antes de genesis no existe raíz; después existe una única raíz AUTH-ROOT en R con datum Root y valor exacto. El compromiso AUTH-CAPITAL existe si y sólo si live, se encuentra en C con datum Capital y valor exacto. live implica issued; issued y closed son monótonos; la emisión de compromiso ocurre a lo sumo una vez. Toda referencia económica usada por una transición legítima pertenece a P. No se exige que todos los UTxOs de R/C sean auténticos. La sonda no quema la raíz: irreversibilidad de extinción L17 no se demuestra aquí.

## Revisión de ramas (argumento condicional por inducción)

Fuentes exactas fijadas en manifiesto, en particular `auth_probe.ak`, los cuatro entrypoints, `dual_split_identity.ak`, `dual_arithmetic.ak`, `dual_ownership.ak` y versiones de dependencias. Los nombres siguientes identifican las funciones de la fuente auditada, no contratos de producto.

| Ruta | Obligación que preserva el invariante | Ejecución efectiva |
|---|---|---|
| Genesis | `validate_mint`: seed exacta, mint_link P/root +1, root_output en root_hash con initial_root, envelope y output exacto. La semilla no puede consumirse dos veces. | Mint(P) |
| Issue | `validate_mint`: input de raíz con policy P y dirección fija, mint exacto de C, output C en capital_hash, spend_link IssueRoot. `validate_root`: no issued/live/closed, firma del dueño de raíz, mint_link P, raíz sucesora idéntica salvo issued/live. | Mint(P) y Spend(R) |
| Close | `validate_root`: input propio y clase, no mint, sin refs, firma, envelope, raíz sucesora exacta salvo closed. | Spend(R) |
| Retire | `validate_mint`: ambos inputs distintos, misma P y destinos fijos, burn C exacto, enlaces Spend específicos y envelope. `validate_root`: closed/live, capital de la misma P, mint y Spend correspondiente, sucesor con live=False. `validate_capital`: misma P, enlaces recíprocos y refund exacto. | Mint(P), Spend(R), Spend(C) |
| Keep | `validate_capital`: input propio, firma de titular, sin mint/refs, envelope y output exactamente igual al consumido. | Spend(C) |
| Observe | `validate_capital`: única referencia Root, ref exacta, misma P/live, firma, no mint, conservación exacta de C. La dirección del peer se deduce de la hipótesis inductiva, no se verifica con un hash local. | Spend(C); lectura de R |

`own_input` vincula el datum recibido al input efectivo; `root_state`/`capital_state` reconstruyen output con token, clase, dirección completa y ADA exactos. `envelope` restringe inputs a los protegidos indicados y un financiador key puro ADA (sin otros activos, datum o script), cardinalidad de outputs y cambio; `no_other_effects` excluye efectos adicionales especificados. Los entrypoints delegan exclusivamente a esos tres validadores y rechazan otros propósitos; los `when` rechazan ramas ajenas. En Issue y Retire, los outputs de raíz, compromiso/pago y cambio son distinguibles por token/datum/dirección, por lo que el conteo exacto no puede satisfacerse con una salida que cumpla dos obligaciones. La conservación de valor y burn completan la ausencia de sucesor C. La política adversarial no es una excepción en el conjunto de programas que pueden alterar P.

Paso inductivo: cualquier cambio efectivo de la proyección de P requiere Mint(P) o consumir un NFT auténtico en su dirección fijada. Las ramas anteriores son las únicas que autorizan esos efectos en esta sonda. Si la transacción no consume ni emite/quema activos de P, no puede alterar esos UTxOs (la mera referencia no modifica). Bajo las hipótesis, los outputs preservan el invariante. Por tanto una raíz de P en dirección incorrecta no es alcanzable desde el estado inicial de esta sonda. El diagnóstico positivo con una raíz fabricada de P en otra dirección no prueba una trayectoria válida. Esta conclusión es condicional a la revisión manual y a la semántica del ledger, no una certificación formal automatizada de la fuente. Una nueva rama puede invalidar el argumento y debe revisarse.

## Explorador finito y controles

Se modelan dos instancias auténticas, cada una con seis estados alcanzables (sin genesis, abierta sin emisión, cerrada sin emisión, abierta con compromiso, cerrada con compromiso, cerrada retirada). Se retiene una cuenta fantasma de emisiones. El modelo proyecta destinos y flags; no enumera valores ADA, firmas, datums arbitrarios, CBOR, orden de inputs, fallos de fase 1 ni transacciones completas. Las 37 acciones etiquetadas por estado incluyen seis rutas por dos instancias y tres identidades de contraparte, más actividad extranjera autocontenida que deja la proyección intacta. La actividad extranjera de duración o cardinalidad arbitraria se abstrae por stutter; no es un supuesto de autenticidad universal. Se recorre hasta punto fijo: 36 estados, 144 aristas aceptadas (incluidos stutters), 1188 rechazadas por el modelo. No son 1332 evaluaciones de scripts.

Once mutaciones **del modelo**, no del código Aiken, deben generar un contraejemplo: destino genesis/issue/keep/close, compromiso conservado tras retiro, referencia cruzada, retiro cruzado, referencia extranjera, reapertura, replay de semilla y reemisión (deshabilitar conjuntamente guardas closed e issued). Estas mutaciones verifican que el explorador detecta violaciones codificadas; no constituyen pruebas adversariales nuevas del validador. No se reclama prueba de corrección del modelo respecto del código. La evidencia histórica de los ataques reales es independiente.

## Próxima frontera y criterios de parada

Continuar con el contrato financiero completo de L13 sólo después de consolidar esta revisión condicional, manteniendo raíz y compromiso como Spend obligatorios y Policy como composición/burn. Incorporar todos los casos de elegibilidad, pagos separados/agrupados, principal vs depósito, suplementos, patrocinio y vencimientos del contrato original, sin exigir nueva credencial ni descriptor. L17 requiere prueba de agotamiento de los registros y no reemisión; no está cubierto por el modelo de un compromiso. El descriptor no se descarta universalmente: sólo no se ha identificado necesidad para esta sonda. Si un nuevo predicado requiere información auténtica no derivable de las garantías previas, estudiar proyección local antes de replicación completa.

Fan-out y SQL: este auditor sólo lee archivos y Git locales, no consulta la cadena ni base de datos. No se mide p95/p99 ni contención, ni se infiere complejidad de liquidaciones a partir de un modelo finito. No se introduce nuevo estado global. Preservar las variantes y el seam de blueprint: la lectura de fuentes es únicamente una auditoría de hashes, no dependencia de ejecución del producto. Sin compilación, firma, envío, publicación, selección o promoción.
