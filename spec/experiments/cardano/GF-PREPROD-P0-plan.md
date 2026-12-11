# GF-PREPROD-P0 — Preparación de entrega

Objetivo: desplegar GrantFlow en preprod sin alterar el laboratorio devnet ni el contrato auditado. El preflight verifica red magic 1, identidad del blueprint, parámetros actuales, conectividad y saldo. No firma, no envía ni solicita faucet. La billetera de prueba se crea una sola vez fuera del repositorio, con archivo privado 0600. La clave del proveedor se suministra mediante `BLOCKFROST_PROJECT_ID`, nunca se registra. No reutilizar semillas de otros entornos.

```bash
cd ~/proyectos/grantflow/off-chain
read -rs -p 'Blockfrost preprod project ID: ' BLOCKFROST_PROJECT_ID; echo
export BLOCKFROST_PROJECT_ID
node experiments/preprod-preflight.mjs --prepare-preprod
unset BLOCKFROST_PROJECT_ID
```

Solicitar test ADA en https://docs.cardano.org/cardano-testnet/tools/faucet/ usando la dirección pública del resultado y elegir preprod. Repetir el preflight después de observar el fondeo, sin crear nuevas billeteras ni solicitar automáticamente fondos. Una apertura requiere tres depósitos de 5 ADA, más comisión y colateral independiente; antes de enviar se seleccionarán UTxOs y se comprobarán mínimos actuales. La publicación de un reference script y una demostración completa requieren fondos adicionales. No asumir que la cantidad otorgada por el faucet alcanza.

## Entrega

- Preservar 011–012 y su evidencia. No cambiar contratos ni parámetros para superar fronteras.
- Preprod: apertura con parámetros propios, verificar transacción y publicar dirección/policy ID efectivos. La identidad de devnet no es la de preprod.
- Frontend reproducible con proveedor externo, sin credenciales incorporadas ni claves de firma en el servidor de lectura. Flujo y alcance explícitos; no simular operaciones exitosas.
- README de GrantFlow, miembros, arquitectura, configuración y evidencia. Identificar el scaffold y las partes preexistentes con exactitud.
- `just build`, `just test` y E2E de GrantFlow, sin reiniciar el laboratorio actual: el script original de integración arranca y desmonta Yaci; un smoke test no es equivalente a un E2E financiero. Ejecutar el ciclo completo en un entorno aislado antes de afirmar cumplimiento.
- Pitch de rentabilidad, commit final y formulario (según reglas proporcionadas: 13 dic 2026 18:00 UTC; pitch PDF 15 dic 18:00 UTC si no hay entrevista).

Limitaciones: sintaxis comprobada; ejecución MeshJS/Blockfrost y disponibilidad del faucet pendientes. Los resultados de saturación son evaluaciones locales, no aceptación por ledger. No usar capital real; recuperación de fondos no implementada.
