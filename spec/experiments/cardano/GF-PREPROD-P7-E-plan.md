# GF-PREPROD-P7-E — Primera liquidación multifinanciador efectiva

Firmar exactamente el candidato P7-D auditado, mediante A y B. A aporta 4 ADA; B 8 ADA. A cubre comisión y depósito de recibo mediante su UTxO operativo. Sólo preprod. No faucet, no reconstrucción ni cambio Aiken.

## Procedimiento

Desde off-chain:

```bash
node --test experiments/tests/preprod-multi-settlement-audit.test.mjs experiments/tests/preprod-multi-settlement-confirmation.test.mjs
node experiments/preprod-multi-settlement-submit.mjs --settle-preprod
```

Sólo ejecutar el segundo comando si pasan 18/18 pruebas. Si el envío quedó pendiente, usar exclusivamente `--observe-preprod`. No borrar el marcador ni reenviar. Preflight comprueba hashes históricos, blueprint, parámetros, estados vivos y candidato; firma parcial y unión con módulo existente, verificación de Ed25519 y preservación byte a byte. Marcador exclusivo antes del POST. Conciliación estricta de entradas, salidas, once estados, billeteras A/B y ambos pagos. El retorno condicional de colateral no se trata como salida normal. Conservar los UTxOs de pago sin consumir durante el experimento.

## Criterios de aceptación

- Hash esperado `6770c31c8ac85eb603d7389d4c7b621606322c7af961f1bb20a3180680809eb9`; 2815 B firmados, fee 749476, 5 redeemers.
- Dos firmas independientes, cuerpo y redeemers intactos. Inclusión observada con valid_contract true y conciliación íntegra.
- A 4 ADA disponibles; B 12; total desembolsado 24; necesidad 002 satisfecha; 11 estados y 71 ADA de custodia. Ambos pagos de 12 ADA vivos. PROJECT, registro de necesidades y recibo histórico preservados. B no paga comisión ni consume colateral.

## Modularización y verificación local

Reutiliza sin modificar preprod-cofunding-audit, preprod-multi-settlement-audit, preprod-cofunding-signatures, preprod-second-need-confirmation. Nuevo módulo puro de auditoría/conciliación y 10 pruebas con fixture derivado de evidencia real y firmas sintéticas. Las 10 pruebas nuevas pasaron localmente usando Blake2b de Python como sustituto de Noble (no incluido en entrega). Sintaxis verificada; integración MeshWallet/Blockfrost pendiente. Transporte REST todavía duplicado y comparación de conjuntos cuadrática en peor caso. No confundir prueba unitaria con validación Plutus, ni inclusión indexada con finalidad irreversible.
