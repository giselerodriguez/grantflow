# GF-FIX-003F3C5C — Fusión de acumulaciones nominales

**Estado:** ACCEPTED_INTERMEDIATE_CANDIDATE. Base experimental seleccionada: dual-budget-fused. No desplegar.

## Base y alcance

HEAD de partida `e89a53be73fdcd2953aa78e3bda237e31c065853`, cierre documental de C5B. Base funcional y computacional: `dual-budget-once` (C5A). C5B `dual-budget-grouped` sigue preservado, no seleccionado. La nueva variante explícita `dual-budget-fused` tiene Core y especialista propios. No cambia el perfil por defecto, ningún contrato externo, tipo, datum, redeemer, AE, GM, regla económica, tasa, autorización, vigencia, composición obligatoria Mint/Spend/Withdraw ni ciclo de vida. No se introducen dependencias ni consultas de red.

La única transformación económica está en `dual_settlement.ak`: `commitment_effect_fused` y `need_effect_fused` sustituyen `nominal_sum(list.filter(...))` por `list.foldl` con suma condicional sobre las mismas líneas, los mismos identificadores y el mismo importe nominal. `compose_dual_state_effects_fused` conserva `agreement_effect_once`, `valid_line`, `historical_consistency`, las cotas, el orden, las tres sumas de deltas y las verificaciones de C5A. Las nuevas rutas en autorización, custodia y forwarding son copias aisladas de C5A que delegan a la nueva composición, no cambian sus predicados. Se conservan los helpers y cuerpos de los controles. No se elimina la segunda resolución de necesidades en el cálculo de cargos de acuerdo: queda como hipótesis separada.

## Equivalencia y riesgo

Para cualquier lista L de líneas tipadas, predicado de pertenencia P e importe nominal v, la suma sobre filter(P,L) coincide con la suma sobre L con término v si P y cero en otro caso (inducción sobre L). Aiken utiliza enteros; no se reemplaza ninguna validación de positividad, límites o conversiones por supuestos del constructor. Se conserva el rechazo de estados no utilizados, faltantes o duplicados, así como los sucesores completos y el residual de autorización. La prueba algebraica sólo cubre el cambio de acumulación; la composición completa requiere pruebas Aiken y auditoría de transacción.

Para L líneas, C compromisos y N necesidades, ambas variantes recorren O((C+N)L) líneas para estas sumas. C5C no materializa las sublistas coincidentes ni hace el segundo recorrido sobre ellas. Sigue habiendo búsquedas y recorridos por estado en otras partes del protocolo. No se afirma mejora asintótica, de latencia ni de concurrencia; el costo de ramas y del UPLC puede contrarrestar el ahorro. No se crea índice, mapa o tabla auxiliar. Fan-out externo inalterado; SQL no aplica directamente; mismas dependencias de UTxO y contención. p95/p99 no medidos.

## Validación preparada

100 pruebas Aiken nuevas: 57 `fused_vector` (46 vectores con resultados esperados de la referencia JS, 10 casos de rechazo de estados tocados y selección, 1 caso cruzado 2 compromisos × 2 necesidades con cuatro líneas, importes exactos y sucesor comparado con C5A); 43 `fused_split` (matriz de C5A, con comparación adicional de sucesor autorizado). Los casos previos permanecen en sus módulos; el generador determinista se amplía sin modificar fixtures anteriores. El caso cruzado es un test Aiken de autoría, no un resultado ejecutado.

Autoría: tres tests nuevos de selector JS y un test actualizado de generación determinista aprobados con Node v22.16.0; se verificó sintaxis JS de los módulos editados y que el archivo generado coincide byte a byte con el prefijo histórico salvo el import ampliado. No se ejecutaron de nuevo las suites acreditadas. No se dispone de Aiken ni de las dependencias Mesh en el entorno de autoría: compilación, Aiken, hashes aplicados, tamaño, publicación, registro y evaluación Mesh pendientes. No hay nueva evidencia de fase 1.

## Gates y decisión

1. Selector C5C y generación determinista, por archivo. Verificar identidad del archivo generado.
2. Aiken `fused_vector` (57) y `fused_split` (43) por separado, con `--deny`; no repetir los controles ya acreditados.
3. Un build y verificar identidades aplicadas nominal, C3D, C5A y C5B frente a evidencia previa. Medir tamaño bruto C5C. Si algún control cambia, detener y explicar antes de medir el candidato.
4. Sólo si el tamaño lo justifica, publicación y registro sintéticos inline. Investigación de registro por referencia independiente, sin cambiar certificados, garantías ni auditor histórico por conveniencia.
5. Distributed-6 y un escenario representativo adicional (p.ej. shared con cardinalidad similar y diferente patrón de coincidencias). Distributed-7 sólo si aporta. Registrar versión, parámetros y fingerprint de cost models disponibles antes de la campaña; si no se obtiene identidad histórica de cost models, declarar la limitación de comparabilidad. No inferir p95/p99 de ejecución individual. No ejecutar la matriz completa de 13 hasta selección definitiva.

Referencia C5A: especialista 15927 B de transporte, publicación estimada 16191 B, registro inline estimado 16331 B, Distributed-6 memoria 17100522, CPU 7371525152, Withdraw memoria 10726532, CPU 4463533314, comisión 2573821 lovelace. Datos históricos, no mediciones nuevas. C5B no es base. Exigir equivalencia y sopesar tamaño, ExUnits, claridad y margen operativo. No exigir que Distributed-7 entre ni fraccionar órdenes. No firmar, enviar, desplegar ni usar UTxO reales. La recuperación financiera, depósitos, referencias, desregistro y cierre siguen pendientes.

Conservar logs originales de cada gate, SHA-256 y blobs staged; no sobrescribir evidencia previa. Registrar resultados y dictamen sólo tras ejecución local. La documentación general se sincronizará en el cierre C5.


## Resultado local y dictamen

Campaña local: 150/150 pruebas PASS, build sin errores ni
warnings. Identidades del monolítico, nominal, C3D, C5A y
C5B preservadas.

Especialista: 15910 bytes de transporte, 17 menos que C5A.
Publicación sintética estimada: 16174 bytes, margen 210.
Registro inline sintético: 16314 bytes, margen 70.

Distributed-6: 17041762 memoria y 7357032166 pasos.
Ahorro frente a C5A: 58760 memoria, 14492986 pasos y
4691 lovelace.

Shared-7: 15162913 memoria y 6958390825 pasos.
Ahorro frente al control C5A de esta campaña:
68748 memoria, 16918318 pasos y 5441 lovelace.

Los presupuestos de Spend y Mint permanecieron idénticos
en ambas comparaciones; el ahorro corresponde a Withdraw.
No cambió el tamaño estimado de las liquidaciones.

Se selecciona C5C como base experimental intermedia por
equivalencia observada, menor tamaño y menor costo frente
a C5A en las topologías medidas. C5B conserva una ventaja
de CPU en Distributed-6, pero no se selecciona.

Distributed-7 no medido. La matriz definitiva sigue pendiente.
Epoch 331 y parámetros explícitos coincidentes. Fingerprints
de cost models capturados separadamente; identidad histórica
y por transacción no acreditadas.

Sin firma, envío, fase 1 ni despliegue. Publicación todavía
cercana al límite. Registro por referencia, recuperación
financiera, depósitos técnicos, desregistro y cierre pendientes.

Evidencia y SHA-256: runs/GF-FIX-003F3C5C-local-summary.json.
