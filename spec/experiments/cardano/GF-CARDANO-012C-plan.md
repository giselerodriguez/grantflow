# GF-CARDANO-012C — Barrido transaccional de saturación

Objetivo: medir frontera de construcción/evaluación en el devnet sin firmar ni enviar. No alterar contrato, parámetros, fondos, registro ni límites. No confundir rechazo del constructor/evaluador con rechazo observado del ledger. Clasificar errores solo luego de inspeccionar el candidato, las rondas y la respuesta del evaluador.

## Diseño

27 escenarios: (C,N,L), C compromisos, N necesidades, L líneas. C1 N1 L1 control positivo; C2 N4 L4/8; C3 N4 L4/6/8/9/10/12; C4 N4 L4/8/12/13/14/15/16; C5 N5 L5/10/12/14/16; C5 N10 L10/12/14/16; C1 N10 L10; C5 N1 L5. Cada arista vale 2 ADA, y las matrices crecen por aristas balanceadas deterministas dentro de cada familia. No se pretende cubrir todas las topologías posibles. Se usan los primeros N nuevos needs (013–022). C=1 usa E; C=4 usa E/F/G/H; otros usan prefijo C/E/F/G/H. La elección de participantes cambia el orden canónico y es una variable de confusión entre familias. La cantidad total liquidada propuesta varía con L. Todas las matrices verificadas por ejecución aislada de JS: cobertura, cardinalidad, saldos y límites por necesidad. Ninguna supera 16 líneas.

Se usa una única identidad ORDER-SAT-012C para mantener el mismo predecesor, con content hash distinto en cada alternativa. No enviar ninguna de estas alternativas. El estado vivo P2 debe coincidir exactamente con los fingerprints guardados. T paga y se declara firmante requerido, pero no firma. Se bloquean operaciones mutantes del proveedor y firma/envío del pagador. Se verifica la raíz, referencia, estado y parámetros; snapshots al principio y al final, también al fallar si es posible. No faucet. No repetir las mutaciones de P2.

## Instrumentación

Por caso: matriz, identidad y contenido, ancla, participantes, entradas y sucesores previstos, CBOR de las serializaciones, SHA-256, tiempos, llamadas al evaluador, resultado/error con detalles y causas, CBOR definitivo, exUnits y fee si se construye. El primer caso debe construir tras evaluación; si falla se interrumpe el barrido. Los restantes errores de build se conservan y se continúa. El experimento no mide p95/p99; secuencia fija y calentamiento no controlado. No instrumenta SQL, concurrencia ni rendimiento del sitio público. El tiempo build incluye instrumentación y persistencia de evidencia.

## Validación previa

Sintaxis Node comprobada; 27 matrices comprobadas por ejecución aislada; formato CBOR de identidades comparado con los tres vectores históricos de 011D por un encoder independiente; fixtures extraídos de los 46 UTxOs de P2. El nuevo script no se ejecutó con MeshJS ni contra el devnet desde el entorno de preparación. Reutiliza APIs ya empleadas en 011C y P2. No se instala dependencia nueva. Se usa la wallet local T únicamente como interfaz de payer del builder, sin exportar claves ni generar firmas.

## Ejecución

```bash
cd ~/proyectos/grantflow/off-chain
node experiments/saturation-evaluation.mjs --evaluate-devnet
```

Guardar y analizar el JSON `saturation-evaluation-*.json`. No ejecutar sobre otra red ni enviar candidatos. Las evidencias son de un laboratorio local, no certificación de producción.
