# GF-CARDANO-012A — Barrido sintético de complejidad y frontera experimental

## Objetivo

Separar el efecto de cantidad de compromisos C, necesidades N y líneas L antes de provisionar nuevos estados vivos. No confundir el costo de un test Aiken con los exUnits de un ledger. La prueba 011D es el anclaje empírico (3/4/9; 5733 B; 10,910487 M memoria; 4,644062230 B CPU).

## Diseño

Nuevo módulo de pruebas `on-chain/validators/project_saturation_test.ak`, reutiliza `settlement_cases.initial` y los mismos helpers de `project_settlement_scale_test.ak` de la línea base 04-F. No altera el contrato, el blueprint, las dependencias ni la red. 24 escenarios de control (cada uno con fixture, ancla y todos los handlers) y 2 fuera del límite (fixture y rechazo): 76 pruebas nuevas. Montos sintéticos constantes por línea (3 ADA), claves sintéticas y un mismo destinatario. El escenario `shape_011d_c03_n04_l09` conserva la topología de 011D, no sus importes, firmas, orden canónico de identidades reales, ni reference inputs adicionales. Las aristas se ordenan por compromiso y necesidad; cada vértice participa. En las familias de densidad el conjunto de aristas es anidado: se parte de una cobertura y se agregan aristas en orden de fila. Esto controla C y N, no todos los demás efectos (distribución de grado y montos totales cambian).

| C | N | L | Objetivo |
|---:|---:|---|---|
| 3 | 4 | 4,6,8,9*,10,12 | Densidad; *topología 011D independiente |
| 4 | 4 | 4,8,12,16 | Densidad |
| 5 | 10 | 10,12,14,16 | Matriz dispersa |
| 10 | 10 | 10,12,14,16 | Más compromisos con N y L constantes frente a 5/10 |
| 1,12,12 | 12,1,12 | 12 | Fan-out, fan-in, disjunto |
| 1,16,16 | 16,1,16 | 16 | Fan-out, fan-in, disjunto |
| 1 | 17 | 17 | Rechazo por límite experimental esperado |
| 10 | 20 | 20 | Rechazo por límite experimental esperado |

El contrato `settlement.ak` fija `max_lines=16`. Una orden que atiende 20 necesidades tiene al menos 20 líneas; no puede ser válida en la versión actual. Una matriz 5x10 densa tiene 50 líneas. No se aumentará el límite ni se dividirá la orden para conseguir un resultado positivo.

## Medición y ejecución

Desde `on-chain`, con Aiken 1.1.24 utilizado en el proyecto:

```bash
set -o pipefail
mkdir -p ../spec/experiments/cardano/runs
log="../spec/experiments/cardano/runs/saturation-aiken-$(date -u +%Y%m%dT%H%M%SZ).log"
aiken check -m 'project_saturation_test.{..}' 2>&1 | tee "$log"
```

Conservar salida íntegra, errores y trazas. El filtro debe seleccionar 76 pruebas, no cero. Si una prueba no termina o falla, registrar el resultado sin alterar parámetros. Los tests `fail` pueden pasar por cualquier rechazo: inspeccionar trazas para atribuir al límite de líneas, no asumirlo solo por PASS. No se invoca `aiken build`, no se firma, no se usa faucet ni Yaci. No reiniciar devnet.

Comparar `sat_fixture`, `sat_anchor` y `sat_all` del mismo escenario. Restar fixture es una aproximación del costo incremental del harness, no una medición exacta por redeemer; comparar curvas y no sumar presupuestos de distintos tests. No clasificar como saturación del ledger por exceder sus exUnits en un test completo. Aiken no disponible en el entorno de generación: pendiente compilación y ejecución en WSL; se replicaron interfaces y sintaxis de tests existentes.

## Continuación 012B–D (propuesta)

Provisionar estados de laboratorio con suficientes compromisos positivos y necesidades nuevas. A y B agotaron saldo; C tiene 14 ADA; las seis necesidades están satisfechas. Separar costos de preparación de los costos de liquidación. Evaluar candidatos válidos mediante reference script con límite de parámetros vigente, sin firmar ni enviar, reutilizando el mismo snapshot para cada serie. Capturar tamaño real del prototipo, exUnits por redeemer, errores y fases, fee, consultas, tiempos y fingerprints. Seleccionar puntos alrededor de la frontera, repetir en orden alternado y distinguir límite de tamaño, memoria, CPU, saldo, colateral, política o constructor. Solo enviar un control válido si se decide explícitamente. 10/20 fuera de cap: registrar rechazo, no modificar semántica. El costo SQL, latencia bajo carga y contención requieren pruebas independientes.
