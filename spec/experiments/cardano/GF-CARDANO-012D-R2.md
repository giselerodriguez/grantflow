# GF-CARDANO-012D-R2 — Corrección de reproducibilidad

## Incidente R1

El barrido se detuvo tras C1-N1-L1 con `budgets: false`, mientras definición, estado y candidato coincidieron. La evidencia R1 tiene SHA-256 `e752f990e5117b4c10f305a1a38103c04107dc7dc2d1e14beaaa3fe4de38a26d`. El histórico 012C tiene SHA-256 `f58299121cbff7c462ecef4f8d66cae94093e5f6c8d7b0c6ff09cabfdea74a2d`.

Comparación independiente: ambos archivos contienen las mismas nueve serializaciones (CBOR y SHA-256), los mismos presupuestos por redeemer en ambas evaluaciones, los mismos 2.154 bytes sin firmar, 636.773 lovelaces de comisión, 2.393.699 unidades de memoria y 984.967.477 pasos. Los diez fingerprints coinciden entre ambos experimentos y antes/después de R1. No hubo firma ni envío.

La causa consistente con el código es `Object.entries()` aplicado al resultado vivo cuando es un Map; el JSON histórico ya es un objeto. La representación viva no quedó registrada como tipo JS, por lo que la atribución exacta se confirma al ejecutar R2.

## Cambio

Normalizar Map y objeto JSON, ordenar por identidad de redeemer, normalizar los enteros a cadenas decimales y exigir cardinalidad `C+N+2`. Comparar todas las respuestas del evaluador, no solamente la última. No se ignoran discrepancias ni se elimina la barrera de reproducción. Los demás controles, 29 matrices, cinco controles históricos, snapshots, parámetros, política, transacciones y reglas de no mutación permanecen sin cambios. El ejecutable y las evidencias R2 tienen nombres nuevos para preservar R1.

## Verificación offline

Node --check; prueba de los comparadores con los 27 casos de 012C, rehidratando Map con BigInt e invirtiendo el orden de las entradas, además de objetos JSON; prueba del caso R1 real; mutaciones de presupuesto, cardinalidad, formato, estado y candidato rechazadas. No se ejecutó MeshJS ni se accedió al devnet desde el entorno de preparación. R2 debe reproducir los cinco controles y completar las 29 evaluaciones para cerrar 012D.

## Ejecución

```bash
cd ~/proyectos/grantflow/off-chain
node experiments/saturation-boundary-r2.mjs --evaluate-devnet
```

Evidencia: `saturation-boundary-r2-*.json`. No firmar, enviar, solicitar faucet ni reiniciar Yaci. Mantener la evidencia R1. No modificar el contrato o parámetros. Si un control falla, conservar la evidencia y detenerse.
