# GF-FIX-003F2B — Composición financiera pura Aiken

## Base y frontera

Base: ZIP `grantflow-main(4).zip` (commit de archivo `4356d1c44a3a2033099b5169a513df281c089a66`, SHA-256 `19f3d0afe182589c970f12014076be31d65e4b2f3ec1797ba8c4488a6993f4f2`), delta F1 y delta F2A (SHA-256 `ca3a80cb127242b8d76ed1cdf1765d14b250a46f98d4a3b4cc1e7441ccf0ebe6`). La aceptación local de F2A se infiere de la solicitud de continuación; no se recibió salida cruda de sus pruebas ni nuevo checkout. F2B es una biblioteca pura Aiken, no un validador ni ABI de datums. Los tipos son preparatorios y no forman parte de un protocolo de intercambio CBOR. No depende de AE ni del código JS. **No desplegar.**

## Contrato económico

`compose_dual_effects(DualBatch) -> Option<DualEffects>` y `valid_dual_effects(batch,candidate)` derivan y comparan los efectos completos. La entrada contiene sólo los estados tocados: compromisos nominales, posiciones de acuerdo con depósito técnico y necesidades con depósito técnico y autorización residual interpretada. Identidades únicas, canónicas, bytearrays de 32 bytes; política y financiador/destinatario de 28 bytes. Entre 1 y 16 líneas (par compromiso/necesidad estrictamente ordenado), listas de cada tipo y selección acotadas a 16; ninguna contraparte ausente ni estado presentado sin efecto. Los presupuestos conservan sus cotas de 16 categorías y 32 relaciones por acuerdo. Una línea tiene nominal positivo uint64 y reconocimiento derivado. Se exige que versiones, relación compromiso-acuerdo, financiador y destinatario correspondan a los estados suministrados. Los cargos de acuerdo se derivan de la categoría de la necesidad, nunca de una categoría elegida por la línea.

El contexto recibe Q, p, q, cinco ventanas comunes (proyecto, cotización, autorización, autoridad, reglas) y la ventana de transacción. La tasa se deriva una vez y las ventanas comunes se comprueban una vez. Las otras tres ventanas (compromiso, acuerdo y valoración) se verifican por estado tocado. Se conserva la regla de contención completa, intervalos finitos semiabiertos. F3 debe construir el contexto a partir de estados autenticados y `ledger_window(tx.validity_range)`, no de fechas arbitrarias del redeemer.

Se agrupan débitos por compromiso, cargos por acuerdo y créditos por necesidad. Un compromiso debe conservar C=D+R+S; el aporte, las devoluciones, la identidad y los depósitos no se modifican. Se reutilizan los predicados de 003C y 003D: la cobertura FULL_REQUIRED se verifica sobre el agregado de todas las fuentes; toda necesidad íntegra tocada pertenece a la selección y toda seleccionada debe ser íntegra y tocada. El sucesor de acuerdo preserva máximos, ámbitos y términos, incrementando consumos derivados; el de necesidad preserva identidad, valoración y evidencia, incrementando el reconocimiento y calculando el residual autorizado esperado. Un chequeo de historia compara sólo los consumos de acuerdos tocados con el reconocimiento de cada necesidad tocada, por resta sobre un residual de control, sin recorrer recibos ni sumar cantidades históricas independientes fuera de la cota. No pretende acreditar el historial de estados omitidos; F1 valida la instantánea observada y F3 debe autenticar los estados de ledger y su continuidad.

Los pagos nominales se agregan por destinatario, los financiadores se deduplican y ambos conjuntos se ordenan por bytearray. Se comprueba igualdad de incrementos nominales y pagos con suma de líneas, e igualdad de incrementos de acuerdos y necesidades con k por suma de líneas. No se suman historiales completos para luego restarlos. El máximo agregado de 16 líneas es inferior a 2^196 cuantos. Se admiten agregados mayores a uint64 cuando están justificados por líneas individuales válidas; esto no acredita su ejecutabilidad real. `valid_dual_effects` compara el resultado completo; no es verificador independiente de la función que lo deriva. Los `expect` internos en búsquedas previamente comprobadas y la rama imposible de longitud distinta no se utilizan como autorización. No se devuelven resultados parciales.

## Diferencias de alcance con F2A

F1/F2A opera sobre el snapshot completo de planificación, vincula referencias y versiones de cotización/autorización y genera un borrador de recibo. F2B comprueba el lote normalizado de estados tocados y los efectos económicos. No reconstruye el hash de planificación ni copia el borrador de recibo, no recibe las referencias UTxO, no comprueba la fase Open ni identidad/versiones de las credenciales de autorización y cotización. Estos elementos deben derivarse y vincularse en el futuro handler autenticado, no ser suministrados libremente por el usuario. El alcance de la selección íntegra también debe estar autenticado por la orden; `selected_full` por sí solo no acredita ese consentimiento. Los estados extra se rechazan en F2B, mientras el snapshot F1 puede incluir estados no tocados. Los vectores comunes contrastan únicamente la intersección de ambos contratos económicos, no establecen equivalencia de sus entradas ni de seguridad de ledger.

## Evidencia reproducible

Node 22.16.0: 46 vectores de referencia (10 positivos, 36 negativos) y una prueba de generación determinista, más 590 regresiones de nueve archivos ejecutados individualmente: 637/637 aprobadas. Los totales positivos se especifican manualmente y se verifican junto con conservación y efectos; los sucesores completos esperados se generan mediante F2A. En Aiken quedan 46 casos comunes más 15 casos específicos de estados tocados y efectos adulterados, 61 en total. El generador no importa Aiken ni lee el blueprint. Regenera byte por byte el módulo de pruebas, deduplicando literales de fixture; no es una prueba independiente de la implementación JS. El cotejo real entre lenguajes depende de ejecutar Aiken localmente.

Desde la raíz:

```bash
node --test --test-reporter=spec off-chain/experiments/tests/dual-settlement-vectors.test.mjs
node off-chain/experiments/dual-settlement-vectors.mjs | cmp - on-chain/lib/grantflow/tests/dual_settlement_vectors_test.ak
cd on-chain
aiken check --deny -m 'grantflow/tests/dual_settlement_vectors_test.{}'
cd ..
just check-modular-publication
```

El último objetivo recompila el blueprint y verifica la publicabilidad sintética del perfil modular existente. Se esperan los hashes anteriores porque no se incorpora la biblioteca a los validadores. No mide el código futuro que la invoque. En autoría no se dispone de Aiken, Mesh ni `just`, por lo que no hay resultado de compilación, ExUnits, ni medición de publicación nueva. No se ejecuta ninguna transacción ni firma. Los resultados se deben registrar después de la aceptación local.

## Coste y obligaciones de integración

Sea L el número de líneas y C/A/N los números de compromisos/acuerdos/necesidades tocados (cada uno <=16). Las búsquedas de líneas y agrupación sobre listas introducen O(L(C+A+N)+L²), además de búsquedas de necesidad para cargos O(LN). El chequeo histórico de estados tocados tiene cota O(N*A*32). Se añade el coste existente de cada presupuesto: O(c*n + b*(c+n)), con c<=16, n<=32 y b<=16, incluyendo validación estructural redundante en 003D. No se afirma que 16 líneas sean ejecutables on-chain. Las ventanas comunes y el mcd no se recalculan por línea, no se lee el historial completo y no se crea ningún UTxO global en este incremento. Fan-out externo cero, SQL no aplica, p95/p99 y costes Aiken pendientes; la composición se deberá medir antes de optimizar. El código del perfil nominal permanece intacto.

F3 debe resolver explícitamente la autorización residual persistente antes de habilitar pagos, vincular referencias y versiones a la orden y su recibo, autenticar todos los datums/NFT, garantizar exactitud de participantes/sucesores, firmas y conservación del valor completo, proteger contra replay y definir el ámbito de selección autorizado. No basta que dos transacciones puedan producir el mismo residual esperado. F4 deberá acreditar publicabilidad y evaluación local con código integrado, min ADA, fees y colateral; FIX-004 recuperación independiente y FIX-006/007 frontera de ejecutabilidad y contención. No se anticipa una arquitectura de estado global de autorización ni se modifica el modelo de dominio sin resolver su ámbito.
