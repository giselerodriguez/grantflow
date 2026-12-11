# GF-PREPROD-P0 — Conectividad y fondeo

Fecha: 2026-12-11. Red Cardano preprod, magic 1. Blockfrost autenticado. Se conservó el blueprint original `81f7eedbeb58312aed7d36268a3a28e3ee6e75bf889716aca36549a5db23bcd4`, hash sin aplicar `ccd3d11e16cb133f2abf0b662fd6ebc81532b7eb5cfb35fd2f0a086c`.

Evidencias (SHA-256 del archivo original):
- `runs/preprod-preflight-2026-12-11T14-06-50-767Z.json`: `70b9f490324abf7aa3a31340204915ce826462a043eb7d57ed65dcdbcbf479f0`.
- `runs/preprod-preflight-2026-12-11T14-11-54-292Z.json`: `8fe3c8dc281beee2895e6e208d69c312d97b512aa0d176722a655d514bd8a5f5`.

Ambas evidencias coinciden en dirección, autoridad, blueprint, red y parámetros. Segunda ejecución reutilizó la billetera. Fondeo manual observado: 10.000 ADA de prueba, un UTxO puro `1a9bec8768a98a2a727181a92db75992863ef64783181d652433b45a2d0aca68#0`, bloque consultado 5516807, slot 141315111. No se firmó ni envió desde P0. No implica una comprobación independiente del consenso de red: evidencia del proveedor.

Parámetros observados: max_tx_size 16384, memoria 17500000, CPU 10000000000, min_fee_a 44, min_fee_b 155381, price_mem 0.0577, price_step 0.0000721, coins_per_utxo_size 4310, collateral_percent 150, ref_script_fee 15, protocolo 11.0. Yaci tenía 16500000 unidades de memoria; no extrapolar presupuestos sin contrastar modelos de costo y contexto.

P0 concluido. No hay proyecto GrantFlow abierto todavía en preprod.
