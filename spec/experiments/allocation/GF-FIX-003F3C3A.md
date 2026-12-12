# GF-FIX-003F3C3A — Candidato de redistribución Mint/Withdraw

**Estado:** preparado para medir; compilación, equivalencia Aiken y publicación pendientes. No desplegar. Se conserva el perfil F3C2 como referencia integral y control negativo. Esta unidad inicia F3C3, no la cierra. No cambia AE, GM, modelo cooperativo, contabilidad dual, ABI nominal ni ciclo de vida. Dos nuevas sondas: `project_dual_split_probe` y `settlement_dual_split_probe`.

## Hipótesis y criterios

El resultado F3C2 (véase [evidencia](GF-FIX-003F3C2.md)) acreditó 128 pruebas Aiken, no publicabilidad: Core 3715, especialista 21501 bytes de transporte Mesh, máximo de transacción 16384. Sólo se cambia el reparto del registro y recibo, para medir ese efecto antes de considerar mover contexto o incorporar un especialista adicional. No se presupone que el ahorro alcance. El Core todavía carece de alta, revisión y retiro; su margen actual no es un presupuesto definitivo. Se preserva la referencia monolítica (bibliotecas y sondas) salvo la corrección sintáctica del `when` indicada por la usuaria. La auditoría independiente posterior a F3C2 exige evidencia de composición, publicación y ExUnits por propósito; no basta que cada propósito aislado acepte.

## Contrato de composición

| Propósito | Obligación |
|---|---|
| Spend de cada input del Core | Dirección completa, datum propio, ancla y retiro cero de especialista fijado inmutablemente. |
| Mint de la política | Mismo ancla real, retirada y redeemer exactos; lee orden del Spend real. Verifica inserción estricta, predecesor y sus dos salidas exactas, +1 NFT del recibo y firma del dueño técnico. Los totales deben coincidir con los del lote; toma el hash del recibo real, no lo calcula otra vez. |
| Withdraw del especialista | Mismo ancla real, Mint del mismo ancla, emisión real exacta +1 de recibo (no basta redeemer), seguidores, vínculo con acuerdo inmutable, raíz, contexto, firmas financieras, composición económica, custodia y pagos. Deriva hash de orden e igualdad de contenido y totales del recibo real. |

Ambos propósitos identifican el mismo predecesor por referencia y las dos salidas por NFT derivado del datum del predecesor real y del ID de orden. Cada búsqueda exige cardinalidad uno; el localizador de Withdraw además exige nombres y salidas distintos. El predicado integral `checked_dual_receipt_io`, reutilizado en Mint, prueba que los tres objetos son exactamente nodos de registro válidos, con valores, datums, direcciones, inserción y mint exactos. Withdraw usa `locate_split_receipt_io` y `split_receipt_content` para localizar y comprobar contenido, sin repetir la verificación de inserción ni confiar en posiciones o excepciones suministradas por el constructor. Un nodo financiero disfrazado de predecesor o salida del registro no puede pasar Mint: el datum y NFT derivado, dirección y valor exactos del registro son obligatorios. El resto de objetos protegidos se comprueba con el mismo `checked_financial_sets` privado. Las garantías criptográficas dependen de resistencia a colisiones y procedencia única de los NFT.

**Dependencia de seguridad:** `checked_split_financial_io`, `valid_split_dual_order`, `validate_split_mint` y `validate_split_withdraw` no son autorizaciones independientes. Las dos rutas están obligadas por la emisión no nula de la política exacta y el retiro de la credencial exacta. El ledger debe evaluar ambos propósitos, y todos los Spend correspondientes, dentro de la misma transacción. `anchored_order` recupera el lote desde `Spend(f.anchor)`, no de una segunda copia. El Core de esta sonda no tiene otra rama Mint. No utilizar el localizador parcial en otra ruta sin acreditar la misma composición. Si en el futuro se agregan ramas Mint, Spend o especialistas, revisar nuevamente este contrato. Un falso positivo aislado de Mint o Withdraw es admisible por diseño únicamente si la conjunción rechaza. El hash real del recibo se prueba en Withdraw; la conservación histórica y el enlace en Mint. La composición económica se ejecuta una vez, en Withdraw. No se elimina ninguna invariante; se evita ejecutar dos veces el cálculo global. El parámetro del especialista es inmutable; distintas versiones implican nuevas políticas, no migración automática.

Equivalencia buscada en el perfil y bajo condiciones del ledger: `V_integral(tx) <=> (todos los Spend && Mint && Withdraw)`, para instancias con las identidades correspondientes. Los tests usan una política sintética común, no demuestran inclusión en ledger. Los 28 casos nuevos reutilizan los fixtures de F3C2; positivos requieren ambos resultados verdaderos, y negativos contrastan la conjunción con el predicado anterior. Casos de asimetría: pago omitido con Mint válido; sucesor histórico alterado con Withdraw válido; hash de recibo incorrecto con Mint válido. También mint ficticio sin activos, mint adicional, omisión de propósito, ancla divergente, retiro positivo, seguidor incorrecto, extra o duplicado protegido, NFT financiero oculto en input/output de registro y replay. Cinco casos separan consumo de Mint, Withdraw, Spend ancla, Spend seguidor y Spend registro. Los costos incluyen preparación de fixture; no sumarlos como presupuesto de ledger. La prueba de equivalencia es finita, no demostración universal ni auditoría exhaustiva.

## Medición y aceptación

Se mantiene `--dual` para F3C2 y se añade `--dual-split` para el candidato. Mismos parámetros, misma forma de aplicación de scripts; no se modifica el límite ni se debilitan los controles de publicación. `script_bytes` histórico sigue siendo transporte de Mesh; nuevos campos `ledger_script_bytes` (payload decodificado usado en hash con prefijo V3), `transport_bytes`, `transport_overhead_bytes` distinguen ambas representaciones. El filtro bruto conserva el umbral anterior sobre transporte (conservador). La publicación realista sintética mide aparte el tamaño de transacción firmado estimado. Primero medir ambos candidatos sin red con el mismo blueprint; luego gate completo del nuevo candidato y nominal. No es necesaria una publicación real.

```sh
cd off-chain
node --test --test-reporter=spec experiments/tests/modular-profile.test.mjs
cd ../on-chain
aiken check --deny -m 'grantflow/tests/dual_custody_test.{}'
aiken check --deny -m 'grantflow/tests/dual_order_io_test.{}'
cd ..
just build-on-chain
cd off-chain
BLUEPRINT_SHA=$(sha256sum ../blueprint/plutus.json | cut -d' ' -f1)
node experiments/modular-size-check.mjs ../blueprint/plutus.json "$BLUEPRINT_SHA" --dual
node experiments/modular-size-check.mjs ../blueprint/plutus.json "$BLUEPRINT_SHA" --dual-split
cd ..
just check-modular-publication
just check-dual-split-publication
```

En autoría: 10 pruebas JS de perfiles/medición y 116 regresiones (30 publicación, 47 parámetros, 39 liquidación modular) en cuatro invocaciones; 126/126 PASS. `node --check` de los dos CLI modificados PASS. Aiken no disponible; se prepararon 28 nuevas pruebas (121 total del módulo de órdenes), no se ejecutaron. Mesh no disponible; no se acreditan tamaños nuevos, compilación ni ExUnits. No hay nuevas dependencias o consultas externas. Búsquedas de objetos del registro lineales en I/O y búsqueda del ancla por cada Spend; Mint hace una lectura adicional del recibo para reutilizar predicado integral; decodificación del redeemer común en Mint y Withdraw puede ser costosa, medir antes de optimizar. No hay recorrido histórico ni nuevo UTxO de escritura común. SQL no aplica, p95/p99 pendientes; la contención del predecesor permanece. F3C3 sólo cierra con publicación, composición y presupuesto total real por propósito medido en laboratorio vertical, además de ausencia de regresión nominal. Si F3C3A aún excede tamaño, investigar mover contexto u otra responsabilidad por separado sin debilitar seguridad. No se reclama cierre de F3C3 ni FIX-003. Alta autenticada, revisiones, min ADA, recuperación y fase 1 real permanecen pendientes. No firmar, enviar ni desplegar.

## Resultado local y decisión experimental posterior

La usuaria obtuvo 10/10 JS, 35/35 custodia Aiken y, tras corregir tres pruebas que confundían `False` con aborto histórico, 124/124 órdenes Aiken sin errores ni warnings. Se preservan las tres pruebas de rechazo explícito y las 124 pruebas corregidas en F3C3B. Evidencia: [Aiken local](runs/GF-FIX-003F3C3A-aiken-local.txt) y [transcripción de tamaños](runs/GF-FIX-003F3C3A-sizes-local.json). En un único blueprint se reprodujeron los hashes F3C2. Core pasó de 3715 a 6855 bytes de transporte (+3140); especialista de 21501 a 19896 (-1605), excede en 3512 el límite completo de transacción. Total pasó de 25216 a 26751 (+1535). No se ejecutó el gate de publicación de C3A por exceso bruto. Los costos unitarios de Mint y Withdraw fueron 4.91 M/1.99 B y 8.25 M/3.38 B respectivamente; incluyen fixture, no son aditivos. Se mantiene C3A como control intermedio negativo de tamaño y se procede a [F3C3B](GF-FIX-003F3C3B.md). No desplegar.
