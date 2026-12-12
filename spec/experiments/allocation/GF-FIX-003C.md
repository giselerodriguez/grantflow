# GF-FIX-003C — Valoración versionada de necesidades (modelo preparatorio)

Estado: implementación pura JavaScript y Aiken; 69 pruebas JS aprobadas en entorno de preparación, 65 pruebas Aiken preparadas, no ejecutadas allí. No habilita emisión, revaloración ni liquidación dual en ningún validador. No es un formato de datum ni un ABI aprobado.

## Contrato económico

Se distingue identidad estable, valoración vigente en el estado y reconocimiento histórico. La identidad del modelo contiene política del proyecto (28 bytes), clave de obligación (32), categoría (1–32), destinatario de pago (28), autoridad de valoración (28) y modalidad `PARTIAL_ALLOWED`/`FULL_REQUIRED`. La clave de obligación debe proceder del registro autenticado existente; aquí sólo se valida su forma. La moneda y Q pertenecen al proyecto autenticado, no a la necesidad. Todos los importes de valoración, autorización residual y reconocimiento están en cuantos (uint256).

La valoración contiene versión positiva uint64, importe no negativo, hash de evidencia de 32 bytes y ventana finita [validFrom, validUntil), en milisegundos POSIX UTC no negativos uint64. Sólo se verifica la forma de la ventana; no se comprueba vigencia ni conversión slot/tiempo. El importe cero es válido: una revisión puede eliminar demanda adicional sin eliminar la obligación registrada. No se comprueba la veracidad de la evidencia por su hash.

Decisión preparatoria: una autoridad de valoración representada por una clave de verificación de 28 bytes y modalidad, categoría y destinatario fijos por identidad. No se permite modificar estos campos por la operación de revaloración. Esto no establece quién puede consentir una revisión ni sustituye GM; cualquier futura rotación de autoridad o cambio de identidad requiere un contrato explícito, no una actualización de importe. La revisión puede proponer otra ventana, pero no extiende autorizaciones, ni demuestra por sí misma que se pueda ampliar la vigencia de la valoración. El caller deberá autenticar el contenido completo, las facultades y las ventanas aplicables.

## Transiciones puras

- Alta: identidad y valoración válidas, versión 1, paid=0. No demuestra unicidad, emisión NFT ni depósito técnico.
- Revisión: versión esperada igual a la anterior; sucesor exactamente v+1 sin desborde; paid e identidad permanecen idénticos. No hay lista histórica en el estado; versión anterior implícita v, vínculo físico por UTxO consumido y recibos queda para integración. La revisión y el crédito son operaciones distintas; no se permite alterar la valoración en un crédito. Revisiones sin cambio de importe pueden actualizar evidencia/ventana con nueva versión y nuevo consentimiento aplicable.
- Consulta: d=max(0,V−P), e=max(0,P−V). El exceso es un indicador económico, no saldo disponible ni derecho automático de devolución. Si V crece de nuevo se resta el mismo P, no el valor de la última cotización ni el pago truncado a V anterior.
- Crédito: versión vigente exacta, k positivo del perfil FIX-003B, suma l positiva de líneas efectivas a esta necesidad a una tasa común, autorización residual A (cuantos) autenticada por el caller. Comprobar l <= floor(min(d,A)/k) ANTES de multiplicar; delta=k*l <= min(d,A), P'=P+delta. En FULL_REQUIRED además delta=d. Esto evita productos mayores que uint256 y no trunca el agregado a uint64. Cada línea individual debe satisfacer FIX-003B, y el caller debe comprobar todos los ámbitos compartidos y la ejecución real del pago. No se acepta delta suministrado independientemente de l y k. El crédito conserva exactamente los demás campos.

Ejemplo: V=1000, P=0; pago 10 lovelace a k=7 -> P=70. Revisión a V=50 -> demanda 0, exceso 20; se rechaza nuevo crédito. Revisión a V=200 -> demanda 130; pago 10 a k=9 -> P=160, demanda 40. El primer pago sigue reconociendo 70, no 90. Una orden con versión 1 o 2 no puede acreditar un crédito bajo versión 3.

## Frontera de confianza y pasos posteriores

Los predicados son puros y no reciben booleanos de autorización. `validValuationRevision`/`valid_valuation_revision` comprueban el sucesor económico a partir de la valoración que éste contiene; el futuro handler debe vincular esa valoración completa al consentimiento autenticado. La igualdad de versión aislada no acredita procedencia, firma ni unicidad del estado. `creditDualNeed`/`credit_dual_need` reciben tasa y residual autorizado ya autenticados, y el agregado de líneas reales; no deben invocarse sobre datos de un cliente sin comprobar. El contrato final debe autenticar NFT, política, raíz, estado, autoridad, unicidad de sucesor, depósitos, identidad de cotización y autorización, y vincular la orden a versión y contenido. También debe decidir las ventanas de revisión y comprobar intervalos del ledger. No se activa ninguna de estas rutas ahora: FIX-003D (límites), E (vigencias) y F (integración vertical) son necesarios antes de habilitar pagos. GM deberá aplicar las facultades institucionales pertinentes; no se introduce una autoridad mutable nueva ni se cambia el modelo de confianza actual.

## Evidencia y control

- 65 casos comunes JS/Aiken: alta, dominios, revisiones ascendentes/descendentes/cero, conservación, sucesor exacto, campos inmutables, desbordes de versión, crédito parcial/íntegro, autorización insuficiente, obsolescencia, agregado superior a uint64 y producto fuera del dominio. Resultados esperados fijados explícitamente; casos de crédito básicos calculados con un oráculo entero independiente.
- 4 casos exclusivamente JS: forma estricta, no mutación/alias de entrada, historia con dos tasas y revisiones, enumeración de 65.610 instancias con oráculo independiente de desigualdades.
- 214 regresiones JS ejecutadas individualmente (97 aritmética, 15 formalización, 42 capacidades compartidas, 60 proyección nominal); total 283/283 con las nuevas. Node 22.16.0.
- No se ejecutó Aiken, Mesh ni el gate `just` en el entorno de preparación. FIX-003B fue confirmado por la usuaria; no se recibió su salida literal de aceptación. No se afirma una nueva medición del tamaño, latencia ni costo Aiken. La incorporación del módulo sin conexión a los handlers debería conservar hashes de los scripts, a comprobar localmente con `just check-modular-publication`.

## Auditoría técnica

Sin dependencias nuevas, consultas externas, SQL, locks o recorrido de recibos. Complejidad de las funciones: número constante de operaciones sobre campos y cantidades acotados; no incluye autenticación del snapshot ni agrupación de líneas. La comparación de sucesor es de tamaño acotado. No medimos p95/p99. La futura revisión consumirá el UTxO de necesidad; una liquidación que lo consume competirá por ese mismo estado, sin requerir una nueva raíz global. El diseño del handler, el comportamiento bajo contención y el presupuesto on-chain quedan pendientes. No desplegar.

## Aceptación local

Desde off-chain: `node --test --test-reporter=spec experiments/tests/dual-valuation.test.mjs` (69). Desde on-chain: `aiken check --deny -m 'grantflow/tests/dual_valuation_test.{}'` (65). Desde raíz: `just check-modular-publication`. Conservar el resultado y cualquier cambio de hash antes de commit. No firma ni envío de transacciones.
