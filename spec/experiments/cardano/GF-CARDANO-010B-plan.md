# GF-CARDANO-010B — Cuatro necesidades nuevas

Estado: implementado, pendiente de ejecución local. Devnet magic 42, contrato y dependencias sin cambios. Entrada: evidencia auditada 010A, 13 estados autenticados por referencias, cantidades y datums. No repetir 010A.

| Necesidad | Importe aprobado (ADA) |
|---|---:|
| EQUIPMENT-009 | 3 |
| EQUIPMENT-010 | 4 |
| EQUIPMENT-011 | 5 |
| EQUIPMENT-012 | 6 |

Todas usan categoría EQUIPMENT, namespace GRANTFLOW-DEVNET y destinatario de prueba previo. Cada necesidad tiene una identidad independiente. Se reutiliza C como pagador externo y A como autoridad de aprobación. C dispone de 74,249708 ADA de cambio y un UTxO de colateral de 10 ADA; no se solicita faucet. A y B conservan sus billeteras externas. Se requieren al menos 40 ADA para depósitos más las comisiones de cuatro registros. La selección es deliberadamente conservadora y específica del escenario.

Se realizan cuatro registros consecutivos, cada uno con raíz en lectura, un predecesor consumido, un sucesor, un nuevo nodo y una necesidad. Se actualiza el registro ordenado según claves criptográficas, no según numeración. Se comprueban enlaces, fondos, datums, colateral separado, conservación, estados preservados, saldos y referencias antes de pasar al siguiente registro. Se deja una barrera persistente de envío en el directorio local de estado y evidencia por paso. Si algún paso falla después de un envío, no repetir automáticamente: conciliar y preparar continuación específica. La serie completa no es atómica: son cuatro altas administrativas distintas, no una liquidación.

Estado esperado: 50 ADA aportados, 18 desembolsados, 32 disponibles, 105 depósitos técnicos, 137 custodia, 21 estados, seis necesidades (dos satisfechas, cuatro nuevas por 18 ADA). El costo real en comisiones queda por medir. No se modifica el capital comprometido. No se realiza ninguna liquidación en este paso.

Ejecutar desde `off-chain`: `node experiments/multiple-needs.mjs --register-devnet`. Conservar JSON `multiple-needs-*.json`. Verificación local del paquete: sintaxis Node, doce vectores de identidad Blake2b-256, correspondencia de referencias con evidencias anteriores y cálculo financiero. MeshJS/Yaci no disponibles para ejecución integral en el entorno de preparación. Sin medición representativa de fan-out, SQL, percentiles o concurrencia. 010C evaluará la orden cruzada sin envío antes de decidir el siguiente paso; no cambiar la semántica de atomicidad para entrar en límites de Cardano.
