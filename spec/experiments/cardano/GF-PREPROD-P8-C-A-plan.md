# GF-PREPROD-P8-C-A — Diferencial de autorización multifinanciador

## Objetivo

Evaluación exclusiva en preprod de la instancia de prueba propia. No firma, envío, faucet, lectura de claves privadas ni modificación contractual. Control de 2 ADA de A + 4 ADA de B para EQUIPMENT-003 (6 ADA aprobados, 0 pagados). Los UTxOs de los dos compromisos, la necesidad, el recibo histórico ORDER-001 y fondos operativos A son entradas del candidato; PROJECT y script se referencian. ORDER-003 se ordena después de ORDER-001; su predecesor conserva identidad, contenido económico histórico y depósito. El recibo nuevo se inserta al final.

## Diseño

| Caso | Autoridades declaradas en el contexto Plutus | Esperado |
|---|---|---|
| positive | A, B | Construcción tras dos evaluaciones |
| missing_A | B | Error de autorización en Plutus |
| missing_B | A | Error de autorización en Plutus |
| recipient_only | Beneficiario | Error de autorización en Plutus |
| positive_repeat | A, B | Candidato y presupuestos idénticos |

Los candidatos utilizan los mismos UTxOs auditados y las mismas transiciones económicas. Se registra CBOR de cada llamada a evaluación, serializaciones, hashes, presupuestos/error y duración. Se compara el primer contexto de cada variante con el primero positivo: firmantes exactos, resto del cuerpo y redeemers idénticos, con normalización explícita de comisión/cambio y colateral condicional; se ignoran testigos provisionales de tamaño del SDK. Cualquier diferencia no prevista implica resultado inconcluso. Se consulta el snapshot de los cuatro conjuntos después de cada caso; se aborta si cambia. Se conserva el snapshot final completo. Una construcción inesperadamente válida se registra y se detienen las restantes variantes negativas; jamás se envía.

El estado `differential_observed_pending_independent_audit` solo significa control positivo repetible, errores en el límite del evaluador y contextos comparables. NO certifica rechazo Plutus ni identifica una regla: hace falta revisar los diagnósticos, distinguir fallos de transporte, fase 1 y fase 2 y, si necesario, reproducir con evaluador local. Un error genérico no es un PASS. La evaluación sin firmas no prueba verificación criptográfica de testigos. El campo de firmantes requeridos del cuerpo es lo que se contrasta aquí.

## Ejecución

Desde `off-chain`:

```bash
node --test experiments/tests/preprod-security-settlement-audit.test.mjs experiments/tests/preprod-multi-settlement-audit.test.mjs
node experiments/preprod-security-authorization-evaluation.mjs --evaluate-preprod
```

Enviar terminal y JSON `preprod-security-authorization-*.json`, incluso si el resultado es inconcluso. No repetir automáticamente. 19 pruebas locales (11 nuevas, 8 regresiones) sobre fixture de snapshot real y CBOR sintético, con sustitución local de Noble por Blake2b Python; MeshJS/Blockfrost no ejecutados localmente. Se reutilizan vectores, decodificador y utilidades de auditores previos; se mantiene un auditor específico porque el histórico fija importes y roles. Persisten duplicación del transporte y lógica de auditoría; consolidación futura sin alterar evidencia. Fan-out esperado: 2 lecturas de configuración, 4 iniciales, 4 por caso y 4 finales (26 con cinco casos y una página por dirección), excluyendo llamadas internas del SDK. No hay SQL ni pruebas de concurrencia/latencia percentil.

## Pendientes

P8-C-B: invariantes financieras, correspondencia del pago e identidad/replay con controles válidos y atribución separada. P9: saturación. No se declara seguridad completa por una campaña finita. No se liquida EQUIPMENT-003 durante estas pruebas.
