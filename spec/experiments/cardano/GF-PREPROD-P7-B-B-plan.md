# GF-PREPROD-P7-B-B — Firma y registro del segundo compromiso

Preservar exactamente el candidato P7-B-A auditado (SHA-256 fijado en el ejecutable). Reutilizar `lib/preprod-cofunding-audit.mjs` sin modificarlo. Nuevo módulo puro `lib/preprod-cofunding-signatures.mjs`: verifica cada testigo Ed25519 contra su autoridad y el cuerpo, y combina exclusivamente dos testigos vkey conservando bytes originales del cuerpo y del mapa de redeemers. Formato limitado al candidato experimental; no es una biblioteca CBOR genérica.

## Ejecución (desde off-chain)

```bash
node --test experiments/tests/preprod-cofunding-audit.test.mjs experiments/tests/preprod-cofunding-signatures.test.mjs
node experiments/preprod-cofunding-submit.mjs --register-preprod
```

Si hay intento previo o resultado incierto, únicamente `node experiments/preprod-cofunding-submit.mjs --observe-preprod`. No eliminar el marcador ni reenviar. Las claves locales permanecen fuera del repositorio; se reutilizan opener y B. No se solicita faucet ni se reconstruye el candidato. Red, modelo de costos, blueprint y snapshots se comprueban antes de firmar. Se vuelve a comprobar el estado antes de enviar. Se crea un marcador exclusivo antes de POST; no es un mecanismo distribuido ni prueba persistencia ante pérdida de energía.

## Criterios de aceptación

- Firmas distintas de A y B, cuerpo y redeemers idénticos, 1220 bytes y comisión 426007 lovelaces.
- Transacción válida observada, dos entradas normales, una referencia, un colateral, tres salidas normales exactas.
- Ocho estados contractuales activos: PROJECT actualizado, compromiso B creado y seis anteriores conservados. Custodia 68 ADA (28 de capital disponible + 40 técnicos). Capital aportado acumulado 40, desembolsado 12, reembolsado 0.
- Fondos de B 74,573993 ADA operativos y 10 colateral. Billetera A, reference script y pago anterior intactos.
- Conciliación de direcciones además de consulta transaccional; no equivale a finalidad irreversible. No consumir el pago durante el experimento.

## Pruebas y límites

Seis pruebas aisladas de firmas sintéticas: positivo, firma repetida, autoridad intercambiada, firma alterada, cuerpo modificado y redeemer modificado. Utilizan el candidato P7-B-A como base y claves efímeras generadas dentro del test, nunca billeteras reales. Ejecutadas localmente con Blake2b de Python como sustituto de Noble. La integración efectiva MeshWallet y Blockfrost no se ejecutó aquí. La firma parcial debe ser un mapa CBOR de un testigo vkey; si el SDK entrega otra representación el proceso falla antes del POST. Las pruebas unitarias no son pruebas del ledger. No se cambia el contrato Aiken.
