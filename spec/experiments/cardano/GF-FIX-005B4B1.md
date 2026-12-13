# GF-FIX-005B4B1 — Optimización aislada de composición L04

Estado: candidato experimental preparado, no compilado ni ejecutado en autoría. Base local `ea2ba4a46f952a0beac88e5118d36fda5ce75f7d`, resumen B4A SHA-256 `17caf02c06f0c3f12bd6d47ac1fd82ba649e20b3b38e8515ce0da44420634b3e`. Snapshot disponible anterior al commit de cierre; la base local se verifica antes de ejecutar. No modificar B4A ni sus evidencias, no modificar ABI, contratos económicos, rutas terminales, AE/GM/SP ni perfiles de publicación. Sólo archivos nuevos.

## 1. Diseño factorial y alcance

| | Composición B4A | Composición optimizada |
|---|---|---|
| Capital integrado | B4A (control) | B4B1 |
| Capital separado | B4B2 | B4B3 |

B4B1 comparte exactamente I/S/M de B4A; cambia P/C aplicados, no sus parámetros ni encoding de acciones. No usa el optimizador de representación `actual_policy_opt`, para aislar la composición. B4A se reconstruye únicamente en el runner de tamaño, no se repiten sus pruebas. El objetivo es el costo marginal de L04 en el núcleo, no desbloquear I. I conserva 18178 bytes y exceso proyectado de 2061 si la identidad aplicada se reproduce. EXIT_CODE=2 esperado; 1 error de integridad/ejecución. Margen diagnóstico 10% = floor(16117*0.90)=14505; no criterio suficiente ni límite de ledger.

## 2. Matriz de responsabilidad previa al cambio

| Predicado de B4A | B4B1 P | B4B1 C | I (inalterado) |
|---|---|---|---|
| Familia distinta P/C/I/S/M | distinct_family | como B4A en su ámbito | distinct_triple |
| Input propio único, datum inline coincide con argumento | — | own_input | raíz exacta y única |
| Dirección completa C, NFT único P, ADA positiva, sin reference script | — | actual_policy sin cambios | salida de raíz exacta, P en datum |
| Identidad I fijada por parámetro, retiro único cero | gate | gate | capital_link |
| Forward exacto con P,C,seed,agreement_hash,manifest_hash,target | target=plan.root | target=own_ref | capital_link |
| Mint(P) real, FinanceCapital(p) | acción efectiva Mint | presencia Mint(P), sin decodificar | extrae acción real y capital_link |
| Spend(p.root), FinanceCapitalRoot(P) | igualdad explícita | acción efectiva Spend | capital_link |
| p.root == own_ref | vínculo por forward | vínculo por forward | p.root == target y raíz única |
| Exactamente tres redeemers | delegado | delegado | capital_link |
| Mint exacto +1 NFT derivado de seed, sin otro mint/burn | delegado | delegado | validate_capital_issue |
| Sin otros efectos, seeds distintas y válidas, firmantes | delegado | delegado | validate_capital_issue |
| Raíz Open, versión, contador +1, dueño, incremento T y sucesor exacto | delegado | autenticación local | validate_capital_issue |
| Acuerdo de referencia auténtico, misma política, funder, id, versión, evidencia, no consumo/recreación | delegado | delegado | validate_capital_issue |
| Ventanas, principal y T positivos, historial acuerdo no reiniciado, titular y funder | delegado | delegado | validate_capital_issue |
| Fondeo, cambio, fee, conservación de valores y salidas, holders permitidos | delegado | delegado | validate_capital_issue |
| Recuperación independiente y otras rutas | ramas originales | ramas originales | sin cambios |

## 3. Argumento de equivalencia condicional

Sea T un contexto de transacción consistente con fase 1, propósitos y redeemers reales, todos los scripts exigidos ejecutados exitosamente. Identidades P,C,I de la familia aplicada, con parámetros comunes inmutables. La prueba no presupone que un datum de dirección C sea auténtico por sí mismo.

1. P en FinanceCapital(p) exige Spend(p.root)=FinanceCapitalRoot(P) y retiro único cero de I parametrizado con el forward completo F(P,C,seed,agreement_hash,manifest_hash,p.root). C en FinanceCapitalRoot(P) autentica input propio con actual_policy, exige Mint(P) presente y el mismo F con target=own_ref. Retiro bajo credencial de script exige ejecución Withdraw de I en el modelo de ledger. Un forward arbitrario no sustituye la credencial fijada. No hay nueva autoridad ni registro mutable.
2. I, usando la credencial efectiva, lee Mint(P), exige FinanceCapital(p'), p'.root=target y ejecuta validate_capital_issue completo. capital_link exige exactos tres redeemers: Mint(P) con FinanceCapital(p'), Spend(p'.root) con FinanceCapitalRoot(P), y Withdraw(I) con F; la igualdad de F obliga p'.root=p.root=own_ref. Bajo fase 1 el argumento de Mint es su redeemer real, por tanto p'=p. Igualdad de contexto y claves de propósito es precondición, no conclusión de una llamada aislada.
3. En consecuencia toda composición L04 aceptada por B4B1 satisface los predicados de capital_link que B4A ejecutaba tres veces, la autenticación local de C y la totalidad de predicados financieros idénticos de I. Recíprocamente una L04 aceptada por B4A satisface los gates de B4B1 al sustituir consistentemente las identidades de familia. No se afirma igualdad bit a bit de transacciones entre políticas distintas. No se prueba equivalencia global de todos los estados alcanzables ni procedencia; no mezclar familias ni migrar NFTs.
4. Las restantes ramas P/C son textualmente iguales salvo nombre de validador e imports; ninguna nueva rama de recuperación ni dependencia W. El nuevo gate NO autoriza aisladamente una operación. Una prueba donde C acepte un redeemer Mint de otra ruta localmente es diagnóstica; el I obligado debe rechazarlo. La ausencia, sustitución o falla de I impide aceptación conjunta.

## 4. Evidencia requerida

58 pruebas nuevas del candidato: 40 escenarios adaptados de B4A (7 positivos, 33 adversariales), 18 específicos de delegación (3 positivos locales deliberadamente incompletos y 15 rechazos). No sumar los positivos locales a una tasa de aceptación de transacciones. Las llamadas a handlers son sintéticas, no ejecutan todos los propósitos del ledger automáticamente; las negativas `fail` acreditan rechazo sintético, no causa única. Las pruebas específicas separan gates locales y especialista en contextos que éstos pueden aceptar localmente. Revisar trazas y nombres, no sólo total. No afirmar fase 1, seguridad transaccional, ExUnits agregadas reales, publicación o disponibilidad. Medir tamaños aplicados mediante el runner nuevo; exige reconstrucción byte/hash de B4A y OPT-03, I/S/M idénticos. Registrar delta vs B4A y costo marginal vs OPT-03. Cualquier diferencia inesperada de control bloquea interpretación; no corregir hashes para forzar PASS.

## 5. Cierre de investigación B4B

B4B1 sólo mide composición; B4B2 sólo partición; B4B3 interacción. B4B4 exige sondas representativas de L13 (R/C, elegibilidad, burn, destinos, suplementos y contador), L15 (R Closed, centinela/cabeza/estado, enlaces, burns y pagos) y L16 (R Closed, centinela/recibo, enlaces, burn/pago), con predicados reales, no stubs. No autorizar nuevos fondos. Comparar tamaño completo publicado, CPU/memoria agregada, referencias, fees, capital técnico recuperable, costos marginales por proyecto y concurrencia; p95/p99 y reintentos sólo con carga y medición. Sin cambios SQL o persistencia. Mantener alcance de locks L04 por raíz y referencia A; no medir historia mediante scans globales. No seleccionar por reserva nominal de 10% ni por bytes aislados. Cinco suficientes para ciclo completo => conservar; sexto si mejora distribución integral; rediseñar composición si núcleo sigue creciendo; rechazar si recuperación comprometida; revisar viabilidad económica si costos excesivos; si ninguna alternativa satisface contratos documentar límite y reconsiderar SP. No optimización indefinida; ninguna arquitectura aprobada. commits exclusivamente locales.
