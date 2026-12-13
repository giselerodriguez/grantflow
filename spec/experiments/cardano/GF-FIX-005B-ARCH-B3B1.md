# GF-FIX-005B-ARCH-B3B1 — Liquidación con identidad separada

## Alcance

Campaña experimental aditiva sobre ARCH-B3A consolidado. Mismo blueprint B2 y mismas cinco identidades. No modifica AE, GM, contratos Aiken ni módulos históricos. No publica, registra, firma ni envía. No acredita fase 1 ni procedencia real de UTxOs. Los compromisos y demás estados siguen siendo fixtures sintéticos independientes, no descendientes de genesis.

## Contrato de integración

P identifica NFTs y mint; C identifica dirección de custodia y spend; S valida composición mediante retiro cero. Tres holders más raíz de lectura. ABI: Mint(3, anchor), Spend(6, P, OwnedOrder) y Spend(7, P, anchor), Withdraw(0, P, C, anchor, seed, agreement_hash). Sin referencia a I o M. Se deriva la intención desde observaciones explícitamente en C y se contrasta cada output esperado, NFT y datum; no se reescribe una transacción real. El auditor reconstruye el plan desde copia privada de las observaciones, contrasta CBOR, tarifas, ExUnits, colateral, conservación y testigos previstos. Se usa la misma composición económica y hash de contenido históricos. Los módulos probe son copias experimentales acotadas de fronteras off-chain previas para preservar sus huellas; no son una nueva API de producción. La consolidación de dichas fronteras queda pendiente.

## Campaña

72 pruebas JS con CBOR sintético y dobles del SDK/evaluador, ejecutadas en el entorno reconstruido (Node 22). Tres perfiles transaccionales: distributed-6, full-4, recipients-5, con idénticos importes y titulares históricos. El runner verifica los parámetros/cost models históricos y las identidades B3A antes de construir. La evaluación real con Mesh/Scalus queda pendiente de ejecución local. Reserva cero explícita para medir la frontera; una segunda comprobación con margen de memoria +1 debe rechazar sin evaluación adicional. Si build falla se conserva diagnóstico literal y no se atribuye causalidad sin evidencia; si el gate rechaza se conserva el resultado con las dimensiones y motivos. No se cambia el límite ni se divide la liquidación para hacer pasar un caso.

## Pendientes

Refund, top-up, mantenimiento, altas económicas, fase y extinción aún requieren campaña transaccional. Emisión autenticada de compromisos, retiro no vacío, revisiones e integración final siguen pendientes. No selecciona arquitectura ni habilita despliegue. Fan-out por caso: 2 lecturas REST, una llamada chain del SDK, una evaluación final si el gate admite; no mide llamadas internas del SDK. Sin SQL nuevo; sin mediciones p95/p99 ni contención efectiva. Se prioriza la liquidación por margen histórico de memoria de Distributed-6 y costo de referencias de 745044 lovelace.
