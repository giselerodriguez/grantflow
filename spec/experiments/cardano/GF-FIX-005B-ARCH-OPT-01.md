# GF-FIX-005B-ARCH-OPT-01

Candidato experimental, aditivo; conserva íntegros los controles ARCH-B2/B3B1. ABI FinanceMint/FinanceSpend/SplitSettlementForward sin cambios. No migra UTxOs, no modifica AE/GM, no firma ni envía. P y C cambian de hash; S/I/M deben reproducirse exactamente.

## Transformaciones y justificación

- Custody: `actual_policy_opt` verifica la forma exacta de los dos mapas canónicos de activos (ADA con nombre vacío, P con un solo NFT de cantidad 1), cantidad ADA positiva u64, dirección C exacta y ausencia de script de referencia. No presupone unicidad global del NFT. API `assets.to_pairs` de stdlib v4.0.0. Se conserva `own_input` (unicidad y datum).
- Spend de liquidación: `settlement_gate` exige el NFT P real y las identidades distintas, mismo Withdraw S de importe cero y mismo redeemer forward, Mint(P) exacto FinanceRecord(anchor). Se deja de repetir la igualdad del redeemer Spend propio y no_other_effects en cada Spend: P exige exactamente cada seguidor, P/S leen el ancla efectiva y ambos comprueban settlement_link con no_other_effects. La evaluación atómica de todos los propósitos y el enlace del redeemer real por el ledger son precondiciones. S requiere mint exacto real, P también; una política Q ajena no autoriza un input P, incluso con datum falso o activos mezclados. No se cambia la semántica de refund, topup, emisión o terminal. Este gate no es una autorización financiera independiente.
- Policy: materializa inputs protegidos una vez y los reutiliza en ancla, cardinalidad, seguidores y hash. Selecciona la raíz con un único filtro P OR C: exige un único input y su Output exacto, contexto, dueño y referencia válida; conserva holders y exclusión de consumidos. Conserva firma, pagos, recibo y mint exacto. No se alteran algoritmos ni reglas de liquidación.
- Settlement y demás especialistas sin cambios. No se promete ahorro hasta medición.

## Campaña

Build, tamaño, cuatro módulos adaptados a los nuevos handlers, tres escenarios sintéticos idénticos a B3B1. Los 16 casos adicionales de settlement ejercitan valor exacto, gate y composición. No repetir las pruebas históricas sin cambios. El runner reconstruye los cinco hashes históricos desde el nuevo blueprint antes de derivar P/C nuevos, verifica los cost models y parámetros históricos y calcula el depósito de holders del candidato sin afirmar publicación. Se mantiene auditor CBOR, límites ledger, rechazo de reserva antes de evaluación adicional. Meta experimental: memoria <= 15.750.000 (reserva 10%); una preadmisión sin reserva no es selección arquitectónica. No hay ajuste de límites ni división de orden. Si build excede recursos, preservar FAIL; no fabricar presupuestos individuales. Los fixtures de compromisos no demuestran procedencia desde genesis.

## Pendientes

Compilación Aiken y mediciones locales. Publicación nueva P/C, genesis y rutas financieras no settlement con las nuevas identidades deben acreditarse antes de seleccionar. Sin p95/p99, fase 1 ni contención efectiva. `architecture_selected=false`, `deployable=false`.
