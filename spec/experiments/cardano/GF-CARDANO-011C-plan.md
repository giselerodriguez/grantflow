# GF-CARDANO-011C — Evaluación de ORDER-006 con reference script

## Objetivo

Reevaluar exactamente la orden que superó el límite de tamaño en 010C-R2 (16917 B de prototipo). Cambiar únicamente el modo de suministro del script para spending/minting. Mantener parámetros, identidad económica, entradas, participantes, pagador C, depósito, predecesor y salidas financieras. No dividir la orden.

Matriz ADA: A [1,2,0,1], B [2,0,3,3], C [0,2,2,2]. Total 18 ADA, 9 líneas, cuatro necesidades. Se espera un candidato de 8 entradas script, 9 redeemers y 2 entradas de referencia. La proyección de tamaño provisional antes de balance definitivo es 5725 B; no garantiza viabilidad computacional.

## Ejecución

Desde off-chain: `node experiments/reference-script-multi-party.mjs --evaluate-devnet`.

Usa el mismo camino de construcción probado en 011B, con verificación estricta de los campos de `definition` de 010C-R2, la proyección financiera y fingerprints de 011B. Registra serializaciones, evaluación, tiempos, tamaños, comisión y evidencia JSON `reference-script-multi-party-*.json`. No firma ni envía; no faucet. No tocar la salida auxiliar. Si falla, conservar evidencia y analizar antes de cambiar nada. La validación local no implica aceptación por ledger.

Estado real inalterado: 21 UTxOs, 137 ADA custodia, 32 ADA capital disponible. Hipotético si se liquida: 36 desembolsados, 14 disponibles, 110 depósitos, 124 custodia y 22 estados. Billetera D y su depósito quedan fuera de la custodia financiera.

Revisión estática y sintaxis verificables; ejecución MeshJS/Yaci pendiente en el entorno local de la usuaria. No se cambian dependencias ni contratos.
