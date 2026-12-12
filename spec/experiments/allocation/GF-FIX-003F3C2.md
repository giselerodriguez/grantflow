# GF-FIX-003F3C2 — Registro, recibo y delegación de liquidación dual

**Estado:** sonda experimental integrada; compilación, pruebas Aiken y gate de publicación dual pendientes de ejecución local. NO DESPLEGAR. No se habilita ninguna transición de alta, revisión, devolución o cierre en estas sondas.

## Contrato y alcance

F3C2 compone F2B/F3A/F3B/F3C1 sin ejecutar AE y sin alterar el perfil nominal. Se añade una política/validador de gasto `project_dual_probe(seed, agreement_hash, settlement_hash)` y un `settlement_dual_probe` sin parámetros. El hash del especialista se fija al parametrizar el Core. El propósito withdraw debe ser del script exacto, de importe cero, y debe tener el redeemer exacto `DualForward(policy, anchor, project_seed, agreement_hash)`. La semilla identifica la instancia del futuro proyecto y el hash del acuerdo se contrasta con la raíz. La emisión inicial que acreditará ese vínculo todavía no existe. El Core admite exclusivamente RecordDualOrder en mint, ExecuteDualOrder en el ancla y FollowDualOrder para los seguidores; exige dirección completa y datum inline de su propio input. El especialista obtiene el lote exclusivamente del redeemer real del ancla consumida, verifica que es el compromiso de la primera línea canónica, exige los seguidores de todos los inputs protegidos y el mint del mismo ancla. Reutiliza la comprobación integral de custodia, contexto, consentimiento y pagos; la composición económica se ejecuta una vez en el especialista, no por seguidor. Se mantiene el registro de credencial (publish sólo RegisterCredential de script) como sonda, sin desregistro.

## Identidad, recibo y replay

Se reutiliza `valid_insertion` del registro ordenado (A -> B se convierte en A -> K -> B); no se agrega un registro global a todos los proyectos. El centinela `DUAL_ORDERS` y los NFT de recibo con dominio `GRANTFLOW/DUAL/RECEIPT/V1` se separan del perfil nominal. Identidad permanente `order_id` de 32 bytes elegida por la aplicación y consentida por firmas de la transacción; no se regenera por reconstrucción o conflicto. El hash de contenido para la nueva ruta se deriva de `GRANTFLOW/DUAL/RECEIPTED-ORDER/V1`, el ID y el hash de contenido F3C1 (política, referencia de raíz, referencias financieras en orden de ledger, contexto, autorización común, selección y líneas). Se excluye el predecesor del hash financiero para no confundir su ubicación con la identidad económica. El ID sí se vincula a las etiquetas de pago. Un cambio de referencia financiera o ID modifica el hash. No equivale al hash de contexto de AE.

El recibo conserva hash, total nominal y total reconocido; la tasa, líneas y versiones se conservan en el contenido de la orden autenticada y su historial verificable, no se recalculan por una tasa posterior. Se conserva íntegro el contenido, dueño y depósito del predecesor; sólo cambia el enlace siguiente. El nuevo recibo tiene depósito técnico explícito y propietario de clave que debe firmar. No se atribuye al dueño una facultad unilateral de retirar un recibo ni se presume que es quien aportó efectivamente las monedas. El suplemento de min ADA y reglas de recuperación permanecen pendientes.

La única emisión propia admitida es +1 del nuevo recibo. Se exige el input exacto por referencia, datum inline, política, NFT, dirección y valor; un sucesor y un recibo exactos por NFT. Custodia excluye únicamente esos objetos después de verificar la inserción completa; no hay excepción por nombre libre ni se modifica el Transaction para simular ausencia de mint. Se rechazan restantes inputs/outputs protegidos que no corresponden a sucesores financieros. La sonda sin recibo F3C1 sigue rechazando mint. El registro impide volver a insertar una clave si parte de un registro auténtico, único, ordenado y no desmantelado. La autenticidad inicial y preservación a través de futuras ramas de ciclo de vida son precondiciones pendientes; no se acredita replay integral en un ledger real. Un ID nuevo no sustituye el consentimiento puntual de los firmantes.

## Costos y frontera

El registro no lee la historia: una entrada, dos salidas y una emisión. Hay contención por predecesor, además de la contención financiera; un centinela no se consume obligatoriamente tras cada orden si existe un predecesor diferente. Las referencias de raíz y código no son escritura global. La búsqueda de predecesor y de sus dos salidas es lineal sobre inputs/outputs; los seguidores requieren búsquedas de redeemer, hasta O(I*R) en el especialista, más el coste de las comprobaciones de custodia y composición ya documentadas. Cada Core verifica retirada/redeemer y ancla, no recompone el lote. Sin SQL, fan-out externo adicional ni medición de p95/p99. Cotas de 16 líneas no acreditan ejecutabilidad ni tamaño de redeemer. No se optimiza eliminando invariantes.

## Evidencia y aceptación local

Autoría: 677 regresiones económicas JS más 116 pruebas de laboratorios modulares (30 publicación, 47 parámetros, 39 liquidación), 793/793 en 14 invocaciones separadas, Node 22.16.0. Dos comprobaciones de sintaxis Node de los scripts de medición. Estas pruebas no ejecutan los nuevos handlers ni el SDK Mesh real. Se añaden 45 casos Aiken al módulo de orden IO (93 en total, incluyendo los 48 anteriores): inserción en centinela y en hueco histórico, replay local, mint exacto, mutaciones de depósito/propietario/hash/reconocimiento, inputs/outputs extra, etiquetas/firmas, y delegación por retiro, ancla y redeemers. Las pruebas llaman los predicados de composición, no demuestran inclusión en ledger. Aiken no está disponible en autoría. Ejecutar por separado:

```sh
cd on-chain
aiken check --deny -m 'grantflow/tests/dual_custody_test.{}'
aiken check --deny -m 'grantflow/tests/dual_order_io_test.{}'
cd ..
just check-modular-publication
just check-dual-publication
```

El nuevo gate compila y aplica los parámetros del perfil dual desde CIP-57, comprueba identidad de scripts y construye/audita publicación y registro sintéticos con los mismos controles del laboratorio nominal y 14 parámetros Mesh/REST. Muestra tamaños brutos antes del rechazo por límite y conserva el umbral preventivo 90%. No se espera que los nuevos hashes sean iguales a los nominales. No se conoce aún si cabe el especialista dual. El blueprint completo cambiará al incorporar dos sondas; los scripts nominales no deberían cambiar. Si el gate dual excede tamaño, detener y medir/descomponer sin debilitar invariantes. No firmar, enviar ni depositar fondos.

F4 requiere construir y evaluar una orden dual integral, con evidencia de presupuestos por propósito y tamaño firmado estimado, autenticar alta/raíces/registro y revisar las facultades de cambios antes de cualquier uso con fondos. FIX-004/005 preservan recuperación y desmantelamiento seguro; FIX-006/007 miden ejecutabilidad y contención. No se declara FIX-003 cerrado hasta completar la aceptación correspondiente.

## Resultado local (2026-12-12; evidencia posterior a autoría)

[Transcripción original](runs/GF-FIX-003F3C2-local.txt), SHA-256 `e6908ff04228fd70c4961f2864cf820d95e5bb0dfe4e55f6ec9b3b5716e2b4ee` (bytes originales, no normalizar finales de línea). Se corrigió el `when` de una sola alternativa del handler mint por `let RecordDualOrder(anchor) = action` según el diagnóstico del compilador. Custodia 35/35 y órdenes 93/93, ambas con 0 errores y 0 warnings tras corrección; build 0 errores/0 warnings. Blueprint SHA-256 `3216ac55e6406a8e060155a90d300e576796081683c7303aae878b003178a944` reportado por gate nominal, epoch 331. Gate nominal PASS (hashes, tamaños, depósitos, comisiones y hashes de transacción reproducidos). Gate dual **FAIL por tamaño**, no por evaluación Aiken:

| Sonda aplicada | Bytes transporte Mesh (medición histórica) | Hash |
|---|---:|---|
| Core dual | 3715 | `dca7b96275a6b26d8dea2800cedb98ea6b4bb7a5e15094d7e7ab8203` |
| Specialist dual | 21501 | `62e1212ad1d4b2f38c3cf2c700b2b3245ac265d201ab5e18d651649c` |

Máximo de transacción 16384; se detuvo antes de construir publicación dual. Tests unitarios: custodia exacta 5.29M memoria/1.94B CPU; orden exacta 6.07M/2.39B; recibo 7.25M/3.04B; delegación completa 11.73M/4.93B. No son ExUnits acumulados de una transacción ni son sumables entre sí. No hubo firma ni envío. F3C2 queda como referencia negativa de publicabilidad y positiva de pruebas unitarias, no se autoriza su despliegue. Véase [F3C3A](GF-FIX-003F3C3A.md).
