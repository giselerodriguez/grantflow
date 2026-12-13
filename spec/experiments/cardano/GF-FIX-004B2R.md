# GF-FIX-004B2R — Publicabilidad y presupuesto del ABI V2

**Estado:** OWNED_ABI_COMPACT_SYNTHETIC_VALIDATED. No desplegar.

## Base y bloqueo

Snapshot `969c32a5f2e6ffd7b73e29a54627ffdbbcf9d57a`, cierre `OWNED_ABI_SYNTHETIC_VALIDATED_PUBLICATION_BLOCKED`. Se verificaron contra el ZIP los SHA-256 de las 13 fuentes y los 10 logs de B2. No se modifica ningún archivo Aiken preexistente, ABI, regla financiera, fuente histórica de laboratorio, evidencia o selector. El blueprint `blueprint/plutus.json` acreditado por F4D2 permanece intocado. Se utiliza exclusivamente `on-chain/plutus.json` para el candidato.

| Métrica | B2 |
|---|---:|
| Core aplicado, bytes ledger | 12713 |
| Especialista, bytes ledger | 16182 |
| Publicación del especialista, tamaño reportado por Mesh | 16425 |
| Límite transaccional | 16384 |
| Memoria Distributed-6 | 17216877 |
| Margen Distributed-6 | 283123 |
| Referencias combinadas, bytes ledger | 28895 |

El rechazo SDK excede el límite por 41 bytes. Eso no es el ahorro suficiente para el criterio conservador de publicación: la geometría histórica medida añade 267 bytes al payload ledger (141 sin firma + cota de 126). Con esa geometría, el especialista tendría que bajar a 16117 bytes ledger o menos (ahorro >=65); 16017 dejaría 100 bytes de margen (ahorro >=165); 15931 restauraría 186 bytes de margen (ahorro >=251). Son objetivos calculados con la envoltura histórica, no resultados del nuevo candidato ni límites universales.

## Corrección on-chain

Nuevo especialista `settlement_dual_owned_compact_probe`, que usa `validate_compact_withdraw` de `dual_owned_compact.ak`. Se conserva el Core de B2 sin cambios de fuente ni ABI y se aplica su parámetro `settlement_hash` al nuevo especialista. El hash aplicado del Core cambia; no hay migración ni promoción. La fuente del especialista B2 queda disponible como referencia diferencial.

- Eliminar intermediarios `Some`/`None` en puntos que la ruta B2 siempre exige con `expect`. Los rechazos de esos predicados siguen siendo rechazos de fase 2. Se conservan comprobación de forward exacto, credencial Script, retiro cero, anchor real, Mint y redeemer correspondiente.
- Resolver recibo/predecesor con las mismas cardinalidades exactas, exclusión de identidades iguales, token unitario en el predecesor y mint exclusivo +1 de la política. No se debilita el contrato Mint/Withdraw ni se traslada una comprobación al cliente.
- Especializar la construcción de la representación de outputs. El pequeño constructor `expected_with_token` reproduce dirección de script, ADA, NFT unitario, datum inline y ausencia de script de referencia de `dual_custody`. Los importes se extraen de los estados ya validados y de los efectos económicos de `compose_authorized_states_resolved`; no introduce otro motor financiero. La semilla de compromiso se valida en ambos extremos y su hash se calcula una vez por extremo en lugar de dos; se conservan los dominios de derivación de tokens históricos.
- Recorrer los pares de estados y titulares mediante un patrón principal y comprobaciones explícitas de las otras dos listas. Mantener cardinalidades exactas, unicidad de token esperado y de referencias, igualdad completa de inputs y outputs, propietario de 28 bytes, igualdad del titular en ambos extremos, orden canónico de propietarios y libertad de orden físico de outputs. No se exige que los titulares sean distintos entre estados. No se elimina ningún chequeo de titularidad.

La pequeña especialización de construcción de outputs duplica deliberadamente sólo la forma de representación, no la aritmética económica; su equivalencia se prueba contra fixtures de B2 que usan los constructores históricos. No se afirma reducción de UPLC ni costo antes de compilar y medir. No cambia la cota asintótica de la pertenencia de conjuntos: las búsquedas repetidas siguen siendo cuadráticas en el peor caso, sobre lotes acotados. No se introduce un tercer validador, estado global, firmas técnicas nuevas ni consultas de red por estado.

## Corrección de H02 (tarifa de referencias)

Fuente de la regla Conway: `https://cardano-ledger.cardano.intersectmbo.org/cardano-ledger-conway/src/Cardano.Ledger.Conway.Tx.html` (`tierRefScriptFee`, `getConwayMinFeeTx`), y `https://developers.cardano.org/docs/learn/core-concepts/fees/`.

Nuevo auxiliar `reference-script-fee.mjs`: stride 25600 bytes, multiplicador 6/5, precio inicial racional tomado de los parámetros, floor una sola vez al final de la suma. Ocho escalones hasta 204800 bytes como tope de soporte explícito; no se extrapola más allá. Cálculo con BigInt, denominador común 5^7, sin floats ni redondeos por tramo. El perfil de entorno existente limita major a 9–11. No se declara soporte de otras reglas de ledger ni admisión universal.

`minimumDualFee` utiliza la tarifa exacta en su perfil de dos referencias V3. El gate F4C recalcula el mínimo desde los campos de evidencia en modo `VKEY_ONLY_CANONICAL`, usando el mismo auxiliar auditado, sin confiar en el mínimo declarado por el adaptador. Esto no constituye dos implementaciones independientes del algoritmo. El modo histórico `VKEY_ONLY` conserva la cota lineal y queda expresamente restringido al primer escalón: no es un bypass del cálculo escalonado. Los valores de F4D2 bajo los parámetros acreditados (precio 15 entero) permanecen intactos. No se modifican las reglas financieras ni se cambia el fee de una transacción ya construida.

Con los datos históricos de B2, 28895 bytes => 25600*15 + 3295*18 = 443310 lovelace. Cálculo sobre la cota firmada canónica (+6+101*N), no nueva evaluación de B2:

| Escenario | Fee B2 | Mínimo calculado | Margen |
|---|---:|---:|---:|
| Distributed-6 | 2671865 | 2671729 | 136 |
| Full-4 | 2419650 | 2419514 | 136 |
| Recipients-5 | 2516727 | 2516591 | 136 |

El margen sigue siendo pequeño. H01 (auditar testigos y cuerpo tras firma efectiva) permanece obligatorio. El nuevo runner evalúa CBOR final con Scalus y mide tarifa del candidato, verifica cost models V3 posicionales Mesh/REST y versión protocolaria, identidad de holders ficticios, hash de integridad, min-ADA, value size y presupuestos. No construye una segunda transacción ni emite dictámenes de producto sobre fixtures V2. El constructor canónico V2 y su integración SP siguen pendientes en FIX-004D.

## Pruebas y criterio de cierre

Autoría Node 22.16.0: 18 pruebas de tarifa, 31 de evidencia y 81 de gate aprobadas (130/130, suites ejecutadas individualmente). Se incluyen los tres vectores de B2 y F4D2, casos de frontera, tasa fraccional, máximo, evidencia insuficiente y bypass del modo histórico. Las pruebas de evidencia usan los dobles ya documentados en F4D2. No acreditan ejecución Mesh ni criptografía real.

37 casos Aiken preparados en `grantflow/tests/dual_owned_compact_test`: 23 casos B2 sobre el nuevo camino, 14 adicionales de forward/Mint, registro, semillas, referencias, output alterado, equivalencia positiva y titular compartido. Se conserva la suite B2 sin modificaciones. Aiken no está instalado en autoría, ni se pudo descargar por falta de red del contenedor. No se declara aprobado ningún caso Aiken del candidato hasta su ejecución local.

Campaña: ejecutar Aiken y compilar; medir identidades y tamaño; intentar publicación sintética del especialista antes de las restantes mediciones; si falla por tamaño, clasificar y preservar el bloqueo. El runner emite `PUBLICACION RECHAZADA`, `PUBLICACION FUERA DE LIMITE BRUTO` o `PUBLICACION FUERA DE COTA` (exit 2); cualquier error inesperado emite `FAIL` (exit 1). No se ocultan fallos ni se promueve un candidato rechazado. Para publicación se conserva la cota comparativa de +126; además se acredita suficiencia de fee para exactamente un vkey CBOR canónico (mapa witness vacío definido, incremento 106 bytes). No se adjuntan testigos ficticios.

Si la publicación especialista pasa, verificar Core y las tres liquidaciones. Comparar contra B2 y C5E bajo los mismos parámetros y cost models. Exigir los límites de ledger, preservar principal/reconocimiento/propietarios y revisar los deltas de memoria/CPU; Distributed-6 no debe empeorar su margen sin análisis explícito. No se selecciona una reserva operativa. No se declara solucionada la publicabilidad hasta la construcción auditada y tampoco se acredita publicación real ni fase 1. No se repite la matriz histórica de 13 fronteras: debe revalidarse sobre el perfil final antes de habilitar custodia.

Fan-out: dos lecturas REST instrumentadas y una llamada Mesh chain por ejecución de red; segunda evaluación offline sin proveedor. SQL: cero. Latencia: construcción y evaluación final registradas, p95/p99 y carga concurrente pendientes. Concurrencia: no cambia el conjunto de estados consumidos ni se añade raíz mutable/global. Complejidad: se reduce trabajo redundante de representación sin afirmar nueva cota asintótica.

Permanecen bloqueantes: publicación efectiva del par, alta autenticada y única, top-ups, recuperación transaccional y terminal, registro compartido, firma/envío, integración de producto, cierre y concurrencia. Sin fondos reales, firma, envío, fase 1 ni despliegue.


## Resultado local

167/167 pruebas: 37 Aiken y 130 JavaScript.
Compilacion sin errores ni warnings.

Especialista reducido de 16182 a 15535 bytes ledger.
Core conserva 12713 bytes ledger.
Identidades historicas C5E, B1 y B2 preservadas.

Ambas publicaciones sinteticas aprobadas.
Especialista: cota 15802 bytes, margen 582 bytes.
Core: cota 12980 bytes, margen 3404 bytes.
Depositos: 67860950 y 55698130 lovelace respectivamente.

Bloqueo sintetico de publicacion B2 resuelto.

| Escenario | Memoria | CPU | Fee lovelace |
|---|---:|---:|---:|
| Distributed-6 | 16997881 | 7339935895 | 2641537 |
| Full-4 | 14678745 | 6669621040 | 2379753 |
| Recipients-5 | 15658376 | 6732910833 | 2488053 |

Tres liquidaciones sinteticas aprobadas.
30 presupuestos Spend/Mint identicos a B2.
Reduccion de los tres presupuestos Withdraw.
Principal, reconocimiento y cantidad de titulares preservados.

Distributed-6 recupera 218996 unidades de margen.
Margen final: 502119 unidades.

Tarifa escalonada: 28248 bytes, 431664 lovelace.
Comision integral contrastada en tres escenarios.
Margen: 136 lovelace en cada uno.

H02 corregido en el perfil soportado.
H01 permanece obligatorio tras firma.
Evaluacion adicional del CBOR final aprobada.
Sin aumento observado de lecturas externas.

No se genera un dictamen SP de producto sobre fixtures.
Se selecciona B2R como base experimental de FIX-004C,
no como perfil desplegado o listo para custodia.

Pendientes: alta autenticada, top-ups, registro,
refund transaccional, integracion canonica SP,
retiro terminal, cierre y concurrencia.
Sin nueva matriz completa de saturacion.
Sin firma, envio, fase 1 ni despliegue.

Evidencia: ../allocation/runs/GF-FIX-004B2R-local-summary.json.
