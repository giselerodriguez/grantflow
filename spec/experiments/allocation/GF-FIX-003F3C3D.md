# GF-FIX-003F3C3D — Efectos estrechos y correspondencia por igualdad exacta

**Estado:** hito experimental validado localmente. Publicación sintética PASS. Evaluación vertical y margen arquitectónico pendientes. No desplegar.
C3C reportó 43/43 pruebas Aiken, cero errores/advertencias, Core 9405 B y especialista 16509 B (transporte). El exceso bruto de 125 B impide publicar; reducirlo hasta 16383 B tampoco acredita publicación. Objetivo de investigación: aproximarse a 14500 B, no un límite nuevo. Evidencia estructurada en `runs/GF-FIX-003F3C3C-local-summary.json`, no log bruto. Se mantiene el perfil anterior como referencia.

## Hipótesis

No se trasladan más responsabilidades a Mint ni se alteran redeemers. C3D reutiliza exactamente `validate_payment_split_mint`, `validate_split_spend`, `anchored_order` y `locate_asset_receipt_io`. El Core fija el nuevo hash del especialista. Withdraw usa `compose_dual_state_effects` y `compose_authorized_states`, que retornan sólo sucesores de compromisos, acuerdos y necesidades. Se conservan cotas, orden, unicidad, vigencias, tasa, destinatarios, versiones, selección íntegra, historia, autorizaciones, débitos y créditos, y tres igualdades explícitas de incrementos: nominal, presupuestario y reconocimiento. No se reconstruyen pagos ni firmantes en Withdraw. El Mint obligatorio de C3C agrupa todas las líneas y comprueba exactamente sus pagos y firmas de todos los compromisos. Cada inserción del agrupador conserva el total anterior más la línea; por inducción la suma agrupada coincide con la suma de líneas, que Withdraw comprueba. La igualdad redundante de suma de pagos agrupados de la referencia no se ejecuta en Withdraw ligero. No se omite la verificación de pagos efectivos ni se relajan límites.

La correspondencia financiera antes y después usa longitud idéntica, tokens esperados únicos y pertenencia por igualdad completa de `Output`. Si hay P esperados con tokens distintos, sus valores exactos los hacen distintos; cada uno debe aparecer en la lista real de P salidas. Por cardinalidad, todos aparecen exactamente una vez, sin salidas sobrantes, ni reutilización, ni sustitución de un estado por otro. La igualdad incluye dirección completa, valor, datum y script de referencia. Se conserva unicidad de referencias de inputs y clasificación de protegidos. Las únicas excepciones de registro siguen autenticadas obligatoriamente por Mint y por la emisión real exacta, no por índices declarados. No se cambia el predicado original.

Se mantienen dos orquestaciones experimentales para conservar los cuerpos históricos y posibilitar comparación. Ambas reutilizan los mismos helpers financieros privados; no son dos modelos económicos independientes. Si el candidato se adopta, factorizar la orquestación común y volver a acreditar tamaños, hashes y pruebas antes de activarlo. La comparación sigue siendo O(P²) en peor caso; no se promete mejora de orden asintótico ni de ExUnits, sólo menos trabajo redundante potencial. La política no tiene ramas de alta/revisión/retiro; no es desplegable aun si publica. Sin nuevos estados de escritura, fan-out ni consultas SQL; p95/p99 y costos de ledger pendientes.

## Evidencia de autoría

16 perfiles, 47 vectores JS, 30 auditoría publicación, 47 parámetros y 39 liquidación modular nominal: 179/179 ejecutados por archivo. Generación Aiken reproducible byte por byte. Se preservan los cuerpos de 201 pruebas de órdenes y 61 pruebas de vectores anteriores. 46 proyecciones de estados comparan contra los resultados JS ya usados en F2B (10 positivas, 36 negativas); 43 pruebas de órdenes ligeras incluyen comparación con C3C, ataques sobre custodia, obligatoriedad de propósitos, autorización y sucesores exactos. Son pruebas preparadas, no ejecutadas aquí. No se dispone de Aiken/Mesh real. La compilación, los tamaños, hashes de variantes previas, publicación y suma real de ExUnits siguen pendientes.

```sh
cd off-chain
node --test --test-reporter=spec experiments/tests/modular-profile.test.mjs
node --test --test-reporter=spec experiments/tests/dual-settlement-vectors.test.mjs
cd ../on-chain
aiken check --deny -m 'grantflow/tests/dual_settlement_vectors_test.{lean_vector}'
aiken check --deny -m 'grantflow/tests/dual_order_io_test.{lean_split}'
cd ..
just build-on-chain
cd off-chain
BLUEPRINT_SHA=$(sha256sum ../blueprint/plutus.json | cut -d' ' -f1)
node experiments/modular-size-check.mjs ../blueprint/plutus.json "$BLUEPRINT_SHA" --dual-lean
```

Sólo si existe margen bruto razonable: `just check-dual-lean-publication` y control nominal, luego evaluación vertical real por propósito. No sumar costos unitarios con fixtures. No cerrar por un PASS bruto, no aumentar límite, no firmar ni enviar. Si no basta, medir la decodificación de la orden y/o un especialista adicional; no recortar garantías.


## Aceptación experimental local

152/152 pruebas aprobadas. Compilación sin errores ni advertencias.
Core: 9405 B. Specialist: 15957 B.
Reducción del especialista respecto de F3C2: 5544 B (25,78 %).
Publicación sintética y registro: PASS.
Margen de registro: 23 B, riesgo arquitectónico crítico.
Perfil nominal: hashes y publicación preservados.
Evidencia: `runs/GF-FIX-003F3C3D-local-summary.json`.

La evaluación acumulada de ExUnits, ejecutabilidad financiera,
ciclo de vida y suficiencia del margen permanecen pendientes.
No se firmaron ni enviaron transacciones.
