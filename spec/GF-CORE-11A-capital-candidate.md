# GF-CORE-11A — Candidato de capital V2 (fase 2 sintética)

Estado: fuentes y pruebas preparadas, **compilación, ejecución Aiken y medición pendientes**. No se cierra 11A. Base: CORE-10C cerrado en `de3286598fb8da77498a60100c813725adc5994e`; regresión de cuatro migraciones 12/12 con SHA-256 `a232504de58112763dcefcc343fb557ac404eefabcfe03431316fd9e1db9ab66`. La entrada de 11A y su verificador de observaciones ya pasaron localmente 7/7; no se repite esa batería. La identidad de su log `41280a42f2099832b52bf87fd12f29afc1c6c7d6a8644ca31fb7767e31a07941` se verifica localmente.

## Entregables

- `core11a_capital_link.ak`: comandos y composición exacta de purposes.
- `core11a_capital.ak`: nuevo estado y predicados de capital; reutiliza aritmética, ventanas, estado de acuerdo, raíz y auxiliares históricos.
- `core11a_policy_probe.ak`, `core11a_custody_probe.ak`, `core11a_capital_probe.ak`: candidatos aislados. Se reutiliza `issuance_dual_split_probe.ak` sin modificarlo.
- `gf_core11a_capital_test.ak`: 25 pruebas nuevas de los handlers con contextos sintéticos; compara el prefijo 0/10/20, mismo NFT, versión, distintos titulares, saldos y recursos técnicos. Incluye casos adversariales de mint y outputs, acuerdo/semilla, autorización de pagadores, expansión sin veto, identidad, vencimiento, replay por versión y preservación de histórico. El test de ampliación con pago previo usa una entrada sintética construida para probar preservación, no acredita liquidación anterior. Las referencias son identificadores ficticios; no se ejecutan transacciones reales ni se exige que representen una secuencia físicamente válida de slots.
- `core11a-capital-size.mjs`: medición diagnóstica de cuatro scripts con parámetros aplicados y hashes comprobados; compara presupuestos históricos. Código de salida 2 significa bloqueo físico proyectado; 1 significa error de diagnóstico. Cero no acredita publicación, ni la familia completa.

Se documenta la decisión en `spec/decisions/GF-DEC-20261215-cardano-capital-abi.md`. Ningún validador histórico es reemplazado. No hay cambios en AE, GM, PostgreSQL ni el modelo nominal.

## Puertas antes de continuar dentro de 11A

1. Verificar la entrada y ambos conjuntos de archivos mediante `check-11a-candidate.py` con el SHA-256 del manifiesto. No se vuelve a ejecutar la regresión PostgreSQL.
2. `aiken check --deny -m 'gf_core11a_capital_test.{}'` (25 pruebas esperadas; no se afirma un resultado antes del log). Preservar los contextos negativos si hay fallos de compilación o ejecución.
3. `aiken build` y huella del blueprint generado. No copiarlo a `blueprint/plutus.json`, ni reemplazar artefactos históricos.
4. Medir scripts aplicados con `node experiments/core11a-capital-size.mjs ../on-chain/plutus.json "$BLUEPRINT_SHA"` desde off-chain. Los datos históricos de B4B4C no son mediciones de este nuevo candidato.
5. Con esos resultados, construir y evaluar transacciones de capital, extraer observaciones del CBOR y entradas auténticas, contrastar con el corpus, min-ADA y ExUnits. No realizar envíos: antes se requiere una vía de recuperación y un plan explícito de despliegue. Todavía no hay builder nuevo, ni extracción autenticada, ni prueba de fase 1/2 del ledger completo, ni conformidad financiera multientorno.

## Alcance de verificación aquí

El contenedor de preparación no dispone de Aiken ni de las dependencias de Mesh instaladas; no se compiló, ejecutó ni midió el candidato. Se realizó inspección estática contra los patrones de las fuentes históricas, comprobación de sintaxis JavaScript con Node y verificación del inventario/hash del delta. No se atribuye un PASS a las 25 pruebas Aiken antes de la ejecución local. El total acreditado continúa siendo 614 pruebas distintas y 50 grupos SQL; el 7/7 de entrada está pendiente de cierre 11A.
