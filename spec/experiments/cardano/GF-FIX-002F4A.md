# GF-FIX-002F4A — Sonda de arquitectura modular para liquidación

Estado: código experimental preparado. Pendiente de compilación Aiken, medición Mesh y validación de ledger. **No desplegar, registrar credenciales ni depositar capital.**

## Motivación y evidencia previa

Resultados aportados por Gisele mediante transcripciones de su entorno local, no repetidos en el entorno de preparación:

- FIX-002E2: blueprint SHA-256 `121b495d16a1cf2995eeb6287baa967cc76479da225b4761311efe1c7f0ea61f`; política sintética `9c924632a832c58deff7a5398fdbbfee58041b9736c8a3bad7cfea6c`; script aplicado de 27.274 bytes. Liquidación sintética de 130 ADA, 6 spends, 7 redeemers, 9 salidas explícitas; CBOR sin firmar 3.687 B, firmado estimado 3.923 B, comisión 1.353.497 lovelace, memoria 7.053.664, pasos 2.851.803.602; hash de cuerpo informado `3cf58ed70d672b88d36e50e887641833b515c2a0ff909fee772e87417b957090`. Evaluación local, sin firma ni envío. La corrección de constructores CBOR precedió al PASS.
- Preprod epoch 331: máximo de transacción 16.384 B, máximo de memoria 17.500.000 y pasos 10.000.000.000; max_val_size 5.000 y coins_per_utxo_size 4.310. Los parámetros pueden cambiar.
- Variante temporal sin siete ramas históricas: 20.058 B, reducción de 7.216 B, 0 errores/15 warnings. Blueprint `e8e6a8e377e3541f27f61019b712457d6c4e68701fab1da08b6edf067e30c278`.
- Variante sin liquidación y sin las ramas históricas: 13.991 B, 0 errores/22 warnings. Blueprint `2004608b704221415e44a10e5248956f9b023a943645cf4c65375718ec223e3e`.
- Variante de liquidación sola: 12.198 B, 0 errores/42 warnings. Blueprint `28ea97f116b9f07759c18c7f7d0bdf0549d0eba4af8c567be26b8ca96de962a0`. Las variantes anteriores no componían entre sí. Sus tamaños no son aditivos.

El script completo excede por sí solo el máximo informado; falta verificar una transacción real de publicación. La evaluación sintética con referencias inventadas no acredita ese requisito.

## Decisión experimental

Conservar un núcleo multipropósito mint/spend por proyecto, con la misma identidad para política y dirección. Los predicados existentes de autenticidad de STT no necesitan sustituir su modelo por dos hashes de estado. Extraer **sólo** la validación global de liquidación a un especialista de propósito withdraw, sin parámetros. El núcleo fija su hash como cuarto parámetro. Orden de instanciación: compilar especialista -> obtener su hash -> parametrizar núcleo -> obtener policy/dirección. No hay dependencia circular ni registro mutable de especialistas. Los UTxO de referencia de código no son estados financieros globales.

`SettlementForward { policy, anchor, agreement_hash }` es el redeemer de withdraw experimental. Debe existir exactamente la entrada del mapa de retiros para la credencial `Script(settlement_hash)` con importe cero y el redeemer correspondiente al propósito `Withdraw` con esos tres campos. La semántica de unicidad de claves y de ejecución de propósitos corresponde al ledger. No basta una referencia al código o un redeemer aislado. El ancla debe ser un input consumido de dirección completa del proyecto, con `LinkedBatchSettlement` y primera línea que la identifique. Cada spend de liquidación (ancla o seguidor) y el mint del recibo exigen esa misma delegación. El seguidor no puede ser su propia ancla. Se deshabilita el perfil histórico en la sonda; no se cambia `project.ak` ni su ABI.

El especialista vuelve a resolver el ancla desde los inputs, lee sus términos y líneas del redeemer real de spend e invoca **la misma** función `validate_linked_batch`, con el acuerdo de proyecto vinculado por el núcleo. No recibe un subconjunto de participantes ni cargos declarados por el cliente. La validación original comprueba autenticación de raíz, compromisos, acuerdos, necesidades y registro, todos los redeemers participantes, firma, conservación, límites, pagos y recibo. Las rutas de alta/cierre/retiro del núcleo se conservan. Esta es una construcción candidata, no una demostración de todas las rutas en ledger.

La seguridad de la delegación depende de que el proyecto instanciado fije el **hash comprobado** del especialista correcto. Elegir una política de proyecto arbitraria no acredita pertenencia a GrantFlow. No se autoriza migración de estados de la política histórica. Una instancia de especialista acepta una orden por transacción en esta sonda; no se garantiza composición de proyectos diferentes que usen el mismo especialista. No se agregan llaves administrativas ni se permite reemplazo dinámico. El hash fijado no demuestra por sí mismo que el especialista implementa las reglas: revisar código y reproducir build.

## Certificados y costo operativo

Se contempla `publish` únicamente para registro de credencial de script. El desregistro y demás propósitos están rechazados. Esta decisión evita que un tercero pueda desregistrar la credencial mediante su handler, pero **no resuelve el costo, la titularidad o recuperación de su depósito de infraestructura**. No registrar todavía: verificar requisitos Conway, estrategia de infraestructura de largo plazo y política de depósito antes del candidato final. No confundir depósito de staking con principal, depósitos de estados ni comisiones. Si se opta por credencial compartida, debe evitarse que el registro/desregistro sea una dependencia de confianza o veto. Evaluar alternativa si no es aceptable inmovilizar ese depósito. El especialista no debe almacenar saldo de principal ni convertirse en autoridad económica.

## Pruebas y medición

Se agregan 27 pruebas al módulo `project_linked_settlement_test` para reutilizar exactamente las fixtures nominales de una orden multicategoría y de dos acuerdos. Total: 49 declaraciones. Positivas: ejecución de todos los spends del protocolo, mint y withdraw; negativas: falta de propósito/credencial/redeemer, retiro no cero, sustitución por credencial de clave, proyecto/acuerdo/ancla incorrectos, perfil histórico, autoseguimiento, ausencia de raíz/firma/pago/mint/seguidor y reinicio de contador. Son llamadas sintéticas a handlers, no evaluación de la transacción por ledger. La prueba positiva debe pasar para que las negativas tengan significado. Se conservan las 22 pruebas anteriores.

Ejecutar localmente desde `on-chain`: `aiken check --deny -m 'project_linked_settlement_test.{}'`. Después `aiken build`. Desde `off-chain`: `node experiments/modular-size-check.mjs ../on-chain/plutus.json "$(sha256sum ../on-chain/plutus.json | cut -d' ' -f1)"`. El laboratorio lee el blueprint generado, comprueba propósito/ABI/hash y parametriza el núcleo con el hash real del especialista. Conserva las mismas semillas sintéticas del laboratorio previo. No consulta red ni usa wallets. No mide tamaños de publicación, ExUnits, comisiones ni disponibilidad de scripts. El SHA calculado es una huella reproducible del build, no una lista de confianza independiente.

Regresiones ejecutadas en el entorno de preparación, Node 22.16.0: 46 motor, 15 límites, 29 intercambio, 3 auditoría, 42 compartidas, 60 proyección, 33 constructor: 228/228. Se comprobó sintaxis JS del nuevo laboratorio, pero no se ejecutó Mesh real ni Aiken porque no están instalados. No se afirma ninguna aprobación Aiken ni tamaño nuevo. No se alteraron blueprint histórico ni evidencias. Se reconstruyó el estado desde los ZIP disponibles, no desde HEAD remoto.

## Criterios de cierre y riesgos

- Arquitectura: dos scripts dentro de SP, no un nuevo núcleo; separar también admisión y recuperación si el margen medido lo exige. No asumir que 16.384 B de código caben en una transacción de 16.384 B.
- Seguridad: verificar la composición real de mint/spend/withdraw, registro de credencial y rechazo de propósitos falsos. No basta aprobar cada handler por separado. Autenticación de estado y conservación permanecen en los predicados previos. No habilitar fondos hasta resolver recuperación independiente y demás garantías pendientes.
- Fan-out: un withdraw global adicional por orden, no por participante; el núcleo comprueba la delegación por spend/mint. No consultas externas en los predicados. SQL no aplica.
- Concurrencia: no se consume un nuevo UTxO global; se conserva la contención de acuerdos/needs/registro, más el límite de composición de una orden por especialista/tx. Probar que la credencial y los scripts de referencia no introduzcan veto operativo.
- Complejidad: búsquedas de inputs y redeemers en cada guardia; la validación financiera completa se invoca una vez en el propósito withdraw, no por input. Costos efectivos y p95/p99 pendientes; no afirmar que se reduzcan ExUnits. Medir primero.
- Despliegue: construir transacciones de publicación reales sin enviar, con ambos scripts; luego evaluar composición con Mesh/ledger. Si no hay margen para FIX-003/GM, repartir responsabilidades adicionales, sin debilitar predicados. La arquitectura final y adaptador se deciden después de esas pruebas.

Referencias técnicas consultadas: [Aiken: forwarding validation](https://aiken-lang.org/fundamentals/common-design-patterns), [Aiken: handlers](https://aiken-lang.org/language-tour/validators), [stdlib v4.0.0: transaction](https://github.com/aiken-lang/stdlib/blob/v4.0.0/lib/cardano/transaction.ak), [stdlib: certificates](https://github.com/aiken-lang/stdlib/blob/v4.0.0/lib/cardano/certificate.ak), [cardano-dev-skills](https://github.com/cardano-foundation/cardano-dev-skills).
