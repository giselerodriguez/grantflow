# GF-FIX-003E — Vigencias independientes

Estado: predicados preparatorios implementados; aceptación Aiken y gate local pendientes. No desplegar. No se habilita ninguna operación financiera dual.

## Antecedentes y contrato

FIX-003D fue reportado como aprobado localmente por la operadora. Se conserva el perfil nominal y la arquitectura modular, sin cambios de ABI, sin modificar validadores ni dependencias. Se materializa la sección 5 de GF-ECON-001. Las funciones nuevas no sustituyen las comprobaciones de identidad, versión, firma, autoridad, fase, custodia y sucesor.

Los instantes se expresan en milisegundos POSIX UTC, enteros entre 0 y 2^64−1. Cada ventana W=[a,b) cumple 0≤a<b≤2^64−1. Una transacción T=[l,u) sólo satisface la vigencia si a≤l<u≤b. Si u=b, no incluye b; si l=b, el pago es inválido. No se valida un instante estimado del backend ni se acepta una intersección parcial.

Para una línea de liquidación, son obligatorias ocho ventanas: proyecto, compromiso, acuerdo, valoración, autorización, tasa, autoridad y reglas. Las dos últimas representan la intersección de **todas** las facultades y reglas aplicables, respectivamente. El futuro handler debe resolverlas de fuentes autenticadas, sin sustituir faltantes por ventanas ilimitadas; este perfil preparatorio exige las ocho entradas explícitas. No hay reloj global ni versión global del proyecto. Un compromiso vencido no invalida los otros compromisos del mismo acuerdo.

La ventana efectiva se obtiene por máximo de inicios y mínimo de fines; si no hay intersección positiva, no hay liquidación ordinaria posible bajo ese contexto. El mismo rango de transacción debe satisfacer cada línea y todas las condiciones comunes de la orden. El cálculo de la ventana no prueba que las versiones sean actuales. Una revisión de valoración o acuerdo no cambia la autorización ni extiende el plazo de inmovilización; el consentimiento y las facultades de revisión se verificarán en los handlers correspondientes. No reutilizar una autorización antigua por mera coincidencia temporal. No se impone aquí una nueva regla de exigibilidad de obligaciones institucionales.

## Frontera Cardano

La referencia exacta utilizada es stdlib v4.0.0, `aiken/interval.ak` (https://raw.githubusercontent.com/aiken-lang/stdlib/v4.0.0/lib/aiken/interval.ak), que define `Interval`, `IntervalBound`, `Finite` y documenta la convención semiabierta de Plutus V3. Véase también https://aiken-lang.github.io/stdlib/cardano/transaction.html para las unidades POSIX ms.

`ledger_window` recibe el intervalo real de Aiken; el futuro handler deberá pasar exclusivamente `tx.validity_range`, nunca extremos aportados como redeemer. Rechaza extremos infinitos (en ambos lados, incluso si no cambian la prueba matemática), inferior no inclusivo, superior no exclusivo, vacíos, inversión y fuera de cota. `ledgerWindow` en JavaScript opera sobre una representación explícita normalizada de esos extremos; no decodifica CBOR ni convierte slots, ni acredita procedencia. La conversión slot/POSIX y la validación de fase 1 siguen pendientes de integración.

La condición de expiración `expiry_time_reached` / `expiryTimeReached` sólo verifica T íntegramente posterior o igual al fin de la ventana propia. No depende de apertura/cierre del proyecto ni de otras ventanas de pago. No valida el derecho de retiro ni autoriza ningún gasto. Por decisión conservadora este perfil exige rango finito semiabierto también en recuperación. Con la cota uint64, un vencimiento igual a MAX_U64 no admite intervalo posterior representable. FIX-004 deberá rechazar plazos de custodia sin ventana de recuperación realizable (incluido ese extremo), con verificación de rangos de slots y horizonte de red; no se afirma que cualquier uint64 sea una fecha alcanzable. No se implementan aún altas ni retiros duales.

## Implementación y pruebas

- `off-chain/coordination/dual-time.mjs`: ocho ámbitos explícitos, BigInt estricto, intersección, contención, adaptador de extremos, condición de expiración. Sin reloj local ni consultas.
- `on-chain/lib/grantflow/dual_time.ak`: equivalentes Aiken tipados, con adaptador de `Interval` de stdlib. Sin conexión a handlers.
- `off-chain/experiments/tests/dual-time.test.mjs`: 79 pruebas aprobadas con Node 22.16.0.
- `on-chain/lib/grantflow/tests/dual_time_test.ak`: 75 pruebas preparadas, no ejecutadas en el entorno de preparación.

Oráculos independientes: 1.296 pares de ventanas mediante enumeración de conjuntos discretos, 6.561 combinaciones de ocho ámbitos y 137.781 intervalos candidatos contrastados por pertenencia de todos sus instantes. Pruebas de frontera exacta, inicio futuro y vencimiento por cada ámbito, infinito y banderas incorrectas, intervalos vacíos, uint64 extremo, ámbitos ausentes y revisiones versionadas. La prueba cruzada C/D demuestra que una revisión no prorroga autorización ni habilita un débito/crédito de versión anterior; la función temporal aislada puede aceptar el mismo intervalo, por lo que la versión sigue siendo una condición independiente.

Regresiones JS ejecutadas individualmente: capacidades compartidas 42, intercambio/proyección nominal 60, modelo dual 15, aritmética 97, valoración 69, acuerdo 77; 360/360. Con las 79 nuevas: 439/439. No se ejecutaron Aiken, Mesh ni just en el entorno de preparación.

## Criterios técnicos y aceptación

Ocho intersecciones de ámbito (siete operaciones binarias), costo constante por contexto sobre enteros acotados; sin historial, consultas, SQL, locks ni estado global nuevo. En la integración, resolver ventanas por participante/ámbito distinto y no repetir derivaciones de tasas innecesariamente; medir ExUnits, tamaño, fan-out, p95/p99 y concurrencia. Sin medición nueva de tamaño de script: los módulos no están conectados a validadores activos. El gate de publicación nominal es necesario pero no acredita el tamaño futuro del perfil dual. Mantener abierto el riesgo H01 (Core al 90,08% en F5).

Ejecución local, por separado:

```sh
cd off-chain
node --test --test-reporter=spec experiments/tests/dual-time.test.mjs
cd ../on-chain
aiken check --deny -m 'grantflow/tests/dual_time_test.{}'
cd ..
just check-modular-publication
```

FIX-003F debe integrar la proyección de compromisos elegibles, cotización única, versiones de acuerdo/valoración/autorización y reconocimiento agregado en ambas unidades, además de autenticación de estados y órdenes; no declarar cierre de SP adaptativo hasta completar las pruebas de composición y publicación. FIX-004 conserva la recuperación efectiva independiente.
