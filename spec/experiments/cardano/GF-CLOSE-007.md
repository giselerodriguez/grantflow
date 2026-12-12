# GF-CLOSE-007 — Puerta experimental y auditoría de cierre

Estado: arnés de comprobación preparado; ejecución con Aiken y MeshJS real pendiente. No se autoriza ni se afirma envío, inclusión, finalidad o cierre efectivo de un proyecto. CLOSE-006 tiene 38 pruebas de composición con dobles reportadas; las cuatro unidades Aiken tienen pruebas focalizadas implementadas y aprobaciones de CI comunicadas por la operadora (no se consultó CI en este entorno). No sumar pruebas pendientes como ejecutadas.

## Comprobación local

1. En `on-chain/`, ejecutar `aiken build` (no `just build`): escribe `on-chain/plutus.json`, no copia al blueprint histórico de raíz. Verificar hash y conservar por separado. Aiken 1.1.24. No editar el JSON generado. El hash nuevo cambia la política y la dirección; los estados históricos no migran automáticamente.
2. En `off-chain/`, ejecutar `node experiments/closure-blueprint-check.mjs ../on-chain/plutus.json <sha256>` con MeshJS 2.0.1 instalado por el lockfile. Usa identidades públicas inventadas y UTxOs sintéticos, serializa/deserializa datums y redeemers reales, construye las partes reales de Mesh, compara las cuatro transiciones y los pagos con expectativas independientes. No usa proveedor ni credenciales. No prueba CBOR de transacción ni Plutus.
3. Opcional, después de PASS anterior: repetir con `--evaluate`. Requiere BLOCKFROST_PROJECT_ID preprod ya configurado; sólo lectura de genesis y parámetros/cost models via `chain()`. No se lee una wallet ni se llama submit. Instancia un builder local sin proveedor, utiliza UTxOs sintéticos y un holder de script de referencia sintético. Comprueba hash del cuerpo, entradas, referencias, colateral seleccionado, firmantes requeridos, burn, outputs, datums, cambio y redeemers del CBOR real, ExUnits positivos y ausencia de witness de firma. No constituye prueba de inclusión: parámetros reales no convierten entradas sintéticas en UTxOs del ledger. Tampoco certifica comisiones, retorno de colateral, límites firmados, finalidad, trazas de proveedor o todas las propiedades del CBOR. Si la API del SDK o el evaluador local falla, registrar error, no sustituir por un resultado simulado. Si el script nuevo excede límites de tamaño incluso con referencia, medir y resolver antes del despliegue. No desplegar ni usar capital real.

No ejecutar estos comandos contra el blueprint histórico: falta BurnCommitment. El hash fijado por el operador debe corresponder al artefacto de compilación revisado; no es por sí mismo una prueba de autenticidad de procedencia. El arnés no modifica archivos, no lee seeds privados, no genera claves ni usa un payer wallet. El paso opcional no fue ejecutado en el entorno de preparación (faltan Aiken y node_modules).

## Campaña de red pendiente — autorización separada

| Caso | Precondición | Evidencia exigida |
|---|---|---|
| C1 beginClosing | Proyecto nuevo Open y autoridad acordada | Raíz sucesora Closing, contador y depósito intactos, firma válida |
| C2 refund | Compromiso con saldo positivo y raíz Closing | Pago íntegro al titular, etiqueta, suplemento separado, sucesor con S=0 |
| C3 retiro | Compromiso agotado y raíz Closing | Quema exacta, depósito al titular acordado, contador N-1, tres redeemers |
| C4 finishClosing | Último retiro confirmado, contador 0 | Raíz Closed sin firma discrecional, principal pendiente cero |
| C5 límites adversariales | Estados auténticos | Evaluación rechazada: cierre prematuro, devolución duplicada, pago desviado, reapertura, registro/liquidación en Closing |
| C6 concurrencia de devolución | Dos compromisos distintos, funding y collateral separados, raíz Closing compartida | Ambas devoluciones; probar independientemente de retiro que consume la raíz |
| C7 concurrencia R1/R2 de CON-005 | Proyecto Open y órdenes distintas con condiciones de aislamiento | Comparar independencia física frente a predecesor común; registrar obsolescencia, no reenviar |

Antes de cualquier envío: aprobación explícita para un proyecto nuevo bajo el script nuevo y red acordada; verificar disponibilidad y titularidad, parámetros, min ADA, tamaño firmado, ExUnits, fees y cuerpo exacto. No reiniciar devnet ni tocar los proyectos históricos. R1/R2 requieren estado Open y deben ocurrir antes del inicio de cierre, si la infraestructura permite aislar variables. Para cada intento preservar intención y hash antes de enviar, no borrar marcadores por timeout, distinguir ausencia del índice de fracaso probado y conciliar efectos; la política de finalidad sigue pendiente. El journal de órdenes CON-002 no se reutiliza sin adaptar explícitamente identidad de las operaciones de cierre. Si no hay permiso o fondos/estados disponibles, marcar pendiente. C5 se evalúa sin envío de candidatos inválidos.

## Dictamen

Funcionalidad de cierre implementada (Aiken + adaptador), comprobación de composición offline reportada; validación de SDK y ledger pendiente. No declarar la campaña completada. Se puede comenzar AE en paralelo con la deuda experimental documentada; no confundir avance del núcleo matemático independiente con validación productiva del SP. Arquitectura: sin dependencias nuevas, separación de evidencia. Fan-out: sin red en modo ABI; en evaluate, genesis y snapshot de parámetros, número interno de lecturas no medido. SQL no aplica. Latencia/ExUnits reales no medidos aquí. Concurrencia: casos C6/C7 pendientes, no locks nuevos. Complejidad: cuatro operaciones unitarias sobre un escenario acotado, sin enumerar proyecto. No se alteran especificaciones ni evidencias históricas.
