# GF-CARDANO-012D — Refinamiento de fronteras y topología

Ejecutar exclusivamente en el devnet local, con el estado de 012C intacto. No firmar, enviar, solicitar faucet, modificar contratos ni parámetros. Mantener `ORDER-SAT-012C`, pagador T, predecesor, referencia y 2 ADA por arista. Las órdenes son alternativas incompatibles entre sí, no operaciones acumulativas.

## Diseño

Los controles repetidos comparan definición, estado de construcción, presupuestos y CBOR sin firmar (o código/detalles del error) con 012C. Si no se reproducen, se interrumpe el barrido. Para casos nuevos se conserva evidencia completa y se continúa ante fallos individuales. Para las variantes `row` y `column`, partir de la cobertura diagonal y añadir aristas en orden por fila o columna respectivamente; `balanced` mantiene el generador original. Todos los casos usan participantes distintos dentro de cada dimensión y respetan saldos y aprobaciones. El orden canónico de líneas no cambia su regla.

| Caso | Modo | Matriz (ADA) |
|---|---|---|
| C1-N1-L1 | balanced | `[[2]]` |
| C4-N4-L16 | balanced | `[[2,2,2,2],[2,2,2,2],[2,2,2,2],[2,2,2,2]]` |
| C5-N5-L10 | balanced | `[[2,2,0,0,0],[2,2,0,0,0],[0,0,2,2,0],[0,0,2,2,0],[2,0,0,0,2]]` |
| C5-N5-L11 | balanced | `[[2,2,0,0,2],[2,2,0,0,0],[0,0,2,2,0],[0,0,2,2,0],[2,0,0,0,2]]` |
| C5-N5-L12 | balanced | `[[2,2,0,0,2],[2,2,2,0,0],[0,0,2,2,0],[0,0,2,2,0],[2,0,0,0,2]]` |
| C1-N6-L6 | balanced | `[[2,2,2,2,2,2]]` |
| C1-N7-L7 | balanced | `[[2,2,2,2,2,2,2]]` |
| C1-N8-L8 | balanced | `[[2,2,2,2,2,2,2,2]]` |
| C1-N9-L9 | balanced | `[[2,2,2,2,2,2,2,2,2]]` |
| C1-N10-L10 | balanced | `[[2,2,2,2,2,2,2,2,2,2]]` |
| C4-N5-L5 | balanced | `[[2,0,0,0,2],[0,2,0,0,0],[0,0,2,0,0],[0,0,0,2,0]]` |
| C4-N5-L8 | balanced | `[[2,0,0,0,2],[2,2,0,0,0],[0,2,2,0,0],[0,0,2,2,0]]` |
| C4-N5-L10 | balanced | `[[2,0,0,2,2],[2,2,0,0,2],[0,2,2,0,0],[0,0,2,2,0]]` |
| C4-N5-L12 | balanced | `[[2,0,0,2,2],[2,2,0,0,2],[2,2,2,0,0],[0,2,2,2,0]]` |
| C4-N5-L14 | balanced | `[[2,0,2,2,2],[2,2,0,2,2],[2,2,2,0,0],[0,2,2,2,0]]` |
| C4-N5-L16 | balanced | `[[2,0,2,2,2],[2,2,0,2,2],[2,2,2,0,2],[2,2,2,2,0]]` |
| C5-N6-L6 | balanced | `[[2,0,0,0,0,2],[0,2,0,0,0,0],[0,0,2,0,0,0],[0,0,0,2,0,0],[0,0,0,0,2,0]]` |
| C5-N6-L7 | balanced | `[[2,0,0,0,0,2],[2,2,0,0,0,0],[0,0,2,0,0,0],[0,0,0,2,0,0],[0,0,0,0,2,0]]` |
| C5-N6-L8 | balanced | `[[2,0,0,0,0,2],[2,2,0,0,0,0],[0,2,2,0,0,0],[0,0,0,2,0,0],[0,0,0,0,2,0]]` |
| C5-N6-L10 | balanced | `[[2,0,0,0,0,2],[2,2,0,0,0,0],[0,2,2,0,0,0],[0,0,2,2,0,0],[0,0,0,2,2,0]]` |
| C3-N6-L6 | balanced | `[[2,0,0,2,0,0],[0,2,0,0,2,0],[0,0,2,0,0,2]]` |
| C3-N6-L9 | balanced | `[[2,2,0,2,0,0],[2,2,0,0,2,0],[0,0,2,2,0,2]]` |
| C3-N6-L12 | balanced | `[[2,2,2,2,0,0],[2,2,0,0,2,2],[0,0,2,2,2,2]]` |
| C5-N5-L10 | row | `[[2,2,2,2,2],[2,2,0,0,0],[0,0,2,0,0],[0,0,0,2,0],[0,0,0,0,2]]` |
| C5-N5-L11 | row | `[[2,2,2,2,2],[2,2,2,0,0],[0,0,2,0,0],[0,0,0,2,0],[0,0,0,0,2]]` |
| C5-N5-L12 | row | `[[2,2,2,2,2],[2,2,2,2,0],[0,0,2,0,0],[0,0,0,2,0],[0,0,0,0,2]]` |
| C5-N5-L10 | column | `[[2,2,0,0,0],[2,2,0,0,0],[2,0,2,0,0],[2,0,0,2,0],[2,0,0,0,2]]` |
| C5-N5-L11 | column | `[[2,2,0,0,0],[2,2,0,0,0],[2,2,2,0,0],[2,0,0,2,0],[2,0,0,0,2]]` |
| C5-N5-L12 | column | `[[2,2,0,0,0],[2,2,0,0,0],[2,2,2,0,0],[2,2,0,2,0],[2,0,0,0,2]]` |

## Ejecución

```bash
cd ~/proyectos/grantflow/off-chain
node experiments/saturation-boundary.mjs --evaluate-devnet
```

Evidencia `saturation-boundary-*.json`. Sintaxis y generadores comprobados localmente; MeshJS/Scalus no ejecutados en el entorno de preparación. La igualdad exacta del control es deliberadamente conservadora. No se interpreta un fallo de reproducción como saturación. El experimento no prueba admisión por el nodo; no se altera el estado financiero. Pendiente: pruebas repetidas de latencia, SQL y concurrencia.
