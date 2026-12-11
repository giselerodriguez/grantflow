# GF-CARDANO-007C — Evaluación diferencial de replay semántico

**Estado:** diseño e implementación preparados, ejecución pendiente en el devnet existente. Baseline 04-F, sin modificaciones on-chain. Requisito: SP-I06; no equivale a protección de facturas duplicadas bajo otra identidad ni a autorización semántica completa.

## Hipótesis

El mismo ID de orden y el mismo contenido económico de 007B no pueden volver a producir una liquidación aunque se reconstruyan referencias actuales y los límites financieros permitan otros 3 ADA. Una orden nueva en las mismas condiciones financieras sí debe ser evaluable.

## Diseño de control

Estado común: saldo 5 ADA, desembolsado 15, necesidad EQUIPMENT-008 pagada 3 de 6. Ambos candidatos proponen saldo 2, desembolsado 18, pagado 6 de 6 y pago de 3 ADA; depósito 5 ADA financiado externamente. Estado hipotético, no ejecutado. Los datums financieros, referencias vigentes, script, predecesor, categoría, destinatario, importe, autoridad requerida y estructura de outputs son comunes. Cambio esperado: identidad, token de recibo, hash de contenido y tag de pago dependientes de ella. Coin selection/fees pueden variar por builder; evidencia debe revisarse.

Registro actual, orden lexicográfico binario de hashes (no del nombre comercial):

`ORDERS → ORDER-001 (383688a6…) → ORDER-003 (ec4866ed…) → fin`.

Ambos consumen el mismo predecesor auténtico de ORDER-001 (007B#2). El receipt de ORDER-003 existente (007B#3) no se consume.

- Control positivo: ORDER-005, `6c6a753ba076f239cb015135ddd032cee2b86ce774b69e7be363ac3962a08f1f`, estrictamente entre los límites. Propone `ORDER-001 → ORDER-005 → ORDER-003`. Hash económico `aaf5a2936213d73cadeda8f30b7a169d2281237e1047740b1aaeea38ba199d2d`. Vectores CBOR reconstruidos y hasheados independientemente en Python.
- Replay: ORDER-003, identidad y contenido de 007B sin cambios (`22a873583d8c4dd93dc18ab57ea44f0a8cd6024fb28133432909784b689691d2`). Propone insertar una clave igual al límite superior. El sucesor de ORDER-001 vuelve a apuntar a ORDER-003; el recibo candidato apunta al ORDER-003 ya existente. La transición candidata es deliberadamente inválida en el registro, no en la aritmética financiera. No es un reenvío de tx ni reutilización de entradas gastadas.

`order_registry.ak::validate_receipt` autentica predecesor y verifica emisión/sucesores, llamando a `obligation_registry.ak::valid_insertion`, cuyo intervalo exige `lower < key < upper`. Para replay falla `key < upper`; no se elige ORDER-003 como predecesor porque introduciría además una colisión entre token de sucesor y token a emitir en la propia transacción. Ambos casos deben incluir 3 spends y 1 mint con el ancla financiera actual y seguidores; el nuevo ID de control no altera las condiciones económicas.

## Ejecución y criterios establecidos antes de medir

Desde `off-chain`: `node experiments/replay-evaluation.mjs`. No cambiar blueprint, dependencias, parámetros, billeteras ni reiniciar Yaci. El script verifica hashes y los diez estados esperados por lectura del indexador. Reusa solo la billetera experimental para selección de inputs y guard de firma; no llama a firma ni envío, ni faucet ni top-up. `topUpCollateral: false`, bloqueo adicional de métodos mutantes del proveedor detectados por nombre. No es un sandbox de red ni una garantía contra una dependencia comprometida. Ejecutar sin otras operaciones concurrentes sobre la billetera o proyecto.

Se instrumentan los métodos de evaluación expuestos por la instancia del proveedor (detección por nombre; no asume una nueva API MeshJS). Si no se encuentra uno, abortar. Se guarda llamada, argumentos, retorno/error, tiempos y resultado del builder. Comparar fingerprints de UTxOs de proyecto y billetera antes y después de cada candidato. No es una instantánea atómica del ledger. No se verifica firma criptográfica al evaluar candidatos no firmados; sí se construye la misma autoridad requerida mediante guard.

| Resultado | Interpretación |
|---|---|
| Positivo construido con evaluación observada; replay falla tras evaluación con diagnóstico atribuible a unicidad | Evidencia favorable a SP-I06 en este escenario |
| Replay construido con evaluación observada | Hallazgo potencialmente crítico; inspeccionar si el evaluador realmente ejecutó scripts. Nunca enviar |
| Ambos fallan | Inconcluso |
| Replay falla antes de evaluación o sin evidencia atribuible | Inconcluso, no demuestra rechazo on-chain |
| Estado observado cambia | Abortar y conciliar; no repetir operaciones |

El estado `differential_observed_pending_attribution` no significa aprobación definitiva: revisar argumentos CBOR, respuestas y punto de fallo, descartando balance, serialización, mínimos, presupuestos, autorización, transportes o errores del builder. Si no hay trazas que distingan `valid_insertion`, correlacionar con predicado y control sintético específico, sin cambiar baseline para la comparación. El script no declara rechazo del ledger; no hay envío. Si ambas construcciones fallan no repetir una liquidación. Preservar JSON generado en `runs/replay-evaluation-*.json`, incluidos fallos. La salida por terminal es compacta.

## Limitaciones y costes

3 entradas de protocolo consumibles por candidato, 1 raíz de referencia, 4 propósitos de script; sin confirmación, throughput ni p95/p99. La instrumentación añade overhead y lecturas, por lo que los tiempos no son comparables directamente con 007B. El registro no recorre historial on-chain, pero añade un recibo por orden y el predecesor crea contención local. La lectura de todos los UTxOs y fingerprints es deliberadamente experimental, no solución escalable. No se mide SQL, cardinalidad, consultas del SDK ni latencia pública. No prueba otras formas de replay ni seguridad integral.

Validación antes de entrega: análisis estático del código 04-F y reconstrucción de vectores; `node --check` del script con Node 22.16.0. No se ejecutó MeshJS 2.0.1 ni Yaci reales en el entorno de preparación. La compatibilidad de la instrumentación del proveedor requiere comprobación en WSL. No se cambió ningún archivo previo.
