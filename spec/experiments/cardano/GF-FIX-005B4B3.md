# GF-FIX-005B4B3 — Capital independiente y composición optimizada

Sonda factorial, no desplegable. Cierre B4B2 obligatorio antes de aplicar pruebas; su commit exacto y SHA de resumen aún no fueron comunicados en autoría. El manifiesto fija el padre conocido B4B1 y la evidencia de tamaño B4B2 reportada. El control local debe acreditar commit de cierre, archivos exactos, resumen y logs; no inventar hashes. Preservar variantes anteriores y blueprint de referencia. Sólo commits locales.

## Distribución y garantías

B4B3 combina exclusivamente la familia de seis scripts y ABI de parámetros B4B2 con los gates L04 de B4B1. K (`capital_dual_split_probe`), I (`issuance_dual_split_probe`), Settlement y Maintenance se reutilizan byte/hash. P y C nuevos; `capital_hash` fijo, nunca registro mutable. P preserva los cinco controles adicionales de alias y `distinct_family`. C preserva `own_input` y `actual_policy`. Otras ramas P/C permanecen iguales a B4B2. Sin cambios de datums, redeemers, contratos, AE/GM/SP, ni recuperación terminal.

| Invariante | P | C | K |
|---|---|---|---|
| Familia distinta | P completo B4B2 | ámbito local | ámbito local |
| Input propio, datum, NFT y dirección | — | autenticación B4B1 | raíz exacta |
| Withdraw fijo cero y forward P,C,seed,acuerdo,manifest,target | gate | gate | capital_link |
| Spend raíz con FinanceCapitalRoot(P) | explícito | propósito propio | capital_link |
| Mint(P), FinanceCapital | propósito propio | presencia Mint(P) | decodificación y composición exacta |
| Tres redeemers, mint exacto, firmas, vigencias, conservación, raíz y acuerdo, holders | delegado | delegado | validate_capital_issue íntegro |
| Rutas terminales | sin cambios | sin cambios | no requerido |

La equivalencia de B4B1 se aplica bajo la sustitución consistente I→K exclusivamente en L04, con misma identidad fija en P/C y mismo contexto real de ledger. K exige FinanceCapital del Mint efectivo, root=target, y `validate_capital_issue` conserva `capital_link` completo; este exige los tres redeemers efectivos y el Withdraw único de cero. En ese modelo la aceptación conjunta implica todos los predicados de composición de B4B2. Los gates aislados NO autorizan capital; no es prueba formal ni acreditación transaccional. No se modifica L05–19. No se usa `actual_policy_opt`.

## Evidencia y métricas

70 pruebas preparadas: 58 adaptadas de B4B1 y 12 adicionales de B4B2 (8 positivas de composición, 3 positivas diagnósticas locales, 59 adversariales). Casos diagnósticos no son aceptación de transacción. No repetir suites históricas. Runner reconstruye OPT-03, B4A, B4B1, B4B2, exige identidad de I/K/S/M respecto de B4B2. Calcula efectos individuales y agregado de interacción: (B4B3−B4B2)−(B4B1−B4A), contabilizando ausencia de K como cero en variantes integradas. Mide bytes referenciables L04; no fees reales. Presupuesto proyectado 16117, objetivo diagnóstico 14505. EXIT 0 sin bloqueo estimado, 2 bloqueo, 1 error. Fan-out previsto 3 propósitos; SQL sin cambios; concurrencia misma raíz y referencia A. Latencia, ejecución agregada, publicación completa, regresión financiera y sondas L13/L15/L16 pendientes de B4B4. No seleccionar arquitectura ni promover. No ejecutar Aiken o Mesh en autoría sin herramientas.
