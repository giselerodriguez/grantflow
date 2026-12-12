# GF-FIX-003F3C3C — Pagos, firmantes y seguidores en Mint obligatorio

**Estado:** sonda experimental, no compilada ni medida en autoría. No desplegar. Se conserva C3B y sus referencias. Evidencia reportada por la operadora en C3B: 12/12 JS, 34/34 Aiken, compilación sin errores ni advertencias, Core 8524 B y Specialist 18100 B de transporte; exceso bruto 1716 B. Véase `runs/GF-FIX-003F3C3B-local-summary.json` (transcripción estructurada, no log bruto). El tamaño combinado se reduce de 26751 a 26624 B. Todavía no se acredita publicación.

## Hipótesis C3C

Se mueve a Mint la verificación de pagos etiquetados, firmas de financiadores y relación de ancla/seguidores, además del contexto, hash y registro ya trasladados en C3B. Withdraw conserva una sola composición económica y la custodia anterior/posterior exacta, incluida la ventana real de ledger. Se simplifica la localización de las excepciones de registro en Withdraw sin decodificar su datum: referencia exacta de predecesor, un único activo de la política en ese input con cantidad uno, NFT de recibo derivado del ID permanente y emisión exacta +1 bajo esa política. Se requieren dos salidas distintas y únicas, localizadas por esos activos. Mint valida independientemente el predecesor auténtico y sus salidas exactas: si existe una inserción válida, el activo del predecesor sólo puede ser el derivado de su datum y los tres objetos localizados coinciden necesariamente. La localización por activos **no** es autenticación aislada. No se aceptan índices de outputs ni una lista libre de excepciones.

| Propósito | Contrato |
|---|---|
| Spend | Sin cambios respecto de C3A/B: dirección y datum propio, delegación fija, mismo ancla. |
| Mint | Mismo redeemer Spend ancla, retiro cero del especialista exacto, Mint de la política exacta; ancla primer compromiso, seguidores exactos; raíz/acuerdo/autoridad/ventanas/hash; recibo, emisión, depósito, titularidad y registro histórico; firmas de todos los compromisos declarados y pagos agrupados por destinatario de líneas. |
| Withdraw | Mismo ancla/redeemer Mint y retiro cero; emisión real exacta +1; excepciones por activos únicos; composición autorizada y custodia exacta de los demás estados protegidos; rango real, totales derivados, autorizaciones, integridad presupuestaria y nominal. |

Mint deriva pagos con el mismo helper de agregación que usa la composición de referencia (orden canónico por destinatario); no recibe pagos ni firmantes libres. La composición comprueba destinatario de cada línea contra necesidad auténtica, todos los compromisos tocados y su identidad/financiador/acuerdo contra estados consumidos, y los totales del lote contra efectos derivados. El conjunto de firmantes exigidos en Mint (todos los compromisos) equivale al conjunto deduplicado de sucesores de compromiso, dado que toda transición válida conserva el financiador y afecta a todos los compromisos del lote. La agrupación de pagos y la extracción de firmantes del contrato de efectos histórico permanecen en la composición de referencia: no se promete ahorro de todo ese trabajo ni menor costo acumulado. No hay segunda composición económica. La agregación de pagos se repite en Mint, una operación acotada a 16 líneas; primero medir ExUnits reales y luego decidir si una interfaz de efectos más pequeña merece otra variante.

No se usa el hash del recibo en Withdraw: Mint calcula ese hash y verifica el recibo con los totales declarados del mismo lote. Withdraw demuestra esos totales, y Mint verifica los pagos contra el hash calculado. La emisión real exacta no nula y el único handler Mint obligan a ejecutar estas verificaciones conjuntamente. Toda extensión futura de la política (alta/revisión/recuperación/otros mint) debe preservar este contrato de propósitos. Las sondas no son una migración ni un perfil de producción. Ningún cambio a AE, GM, semántica económica, tipos de redeemer, nominal o límites de publicación.

## Pruebas y criterios

43 pruebas Aiken nuevas, 158 casos previos conservados. Incluyen equivalencias positivas con C2/C3A/C3B, omisión de propósitos, Mint real, límites y sucesores, cambio de raíz, pago omitido/duplicado/incorrecto, firma faltante, financiador declarado distinto del auténtico, registro con activo falso o datum ausente, replay, totales falsos y agregación de varios destinatarios. Se distingue aceptación parcial deliberada de aceptación conjunta. No es prueba universal de equivalencia. En autoría: 14 JS perfiles, 30 auditoría publicación, 47 parámetros, 39 liquidación modular (130/130); CLI pasan `node --check`. No se ejecutó Aiken, Mesh real ni just. No se acredita tamaño ni costo del nuevo candidato. Se preservan cuerpos de funciones y pruebas anteriores; hashes compilados de referencias a confirmar.

```sh
cd off-chain
node --test --test-reporter=spec experiments/tests/modular-profile.test.mjs
cd ../on-chain
aiken check --deny -m 'grantflow/tests/dual_order_io_test.{payment_split}'
cd ..
just build-on-chain
cd off-chain
BLUEPRINT_SHA=$(sha256sum ../blueprint/plutus.json | cut -d' ' -f1)
node experiments/modular-size-check.mjs ../blueprint/plutus.json "$BLUEPRINT_SHA" --dual-payment
```

Si ambos caben con margen, ejecutar gate nominal y `just check-dual-payment-publication`; aún faltará medir suma real de ExUnits por propósito en transacción sintética representativa y reservar margen de ciclo de vida. No cerrar ni activar por un PASS bruto. Si no cabe, evaluar reducción de representación/decodificación y una separación adicional de SP con evidencia: no continuar trasladando indiscriminadamente código a un Core que también debe crecer. No se añaden llamadas externas, estados globales de escritura ni recorridos históricos; SQL no aplica; p95/p99, costo acumulado y ejecutabilidad pendientes. Se mantiene contención por participantes y predecesor. No firmar, enviar ni desplegar.
