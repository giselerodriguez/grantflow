# GF-PREPROD-P9-C-PILOT

## Puerta de planificación

Plan del 11 de diciembre de 2026: `preprod-saturation-plan-2026-12-11T20-56-05-308Z.json`.
SHA-256: `6fc8e2d755f0f678b5c1a7abae89e2ab1c6bdaf4b7183f0f2e2a390f5b9c87d5`.
La evidencia coincide byte a byte con la referencia local; el SHA de 10-B coincide con la base fijada. Python: 37 matrices, 356 líneas, capacidades y firmantes, 7 compromisos y 11 necesidades pendientes comprobados contra los datums, 29 matrices exactamente iguales a 012D-R2 y 8 extensiones. Son alternativas, no pagos acumulativos. 185/185 pruebas de experimentos en el repositorio de Gisele, antes del piloto.

## Piloto

Sólo C1-N1-L1: compromiso C (40→38 ADA disponibles), EQUIPMENT-004 (0→2 ADA pagados de 10), un pago hipotético de 2 ADA; dos firmantes requeridos (A y C), cuatro redeemers (tres spend, un mint), cuatro entradas normales, dos referencias, un colateral y seis salidas normales. Nueva orden hipotética ORDER-SAT-P9C, content hash `02ddd1bbd996a1faa0a53b0d088c2c515d8535f27f064d7203508aabd353d6d0`. Usa el último recibo histórico como predecesor. No se firma ni envía; el estado de 38 UTxOs contractuales debe permanecer intacto. El recibo adicional exigiría 5 ADA de depósito si la transacción fuera ejecutada.

El módulo puro define las transiciones para los 37 casos; el driver sólo admite el piloto. Audita cuerpo, inputs, referencias, salidas, datums, mint, firmantes requeridos, redeemers, presupuesto, comisión y colateral. El driver comprueba hashes de antecedentes y blueprint, parámetros y modelo de costos, snapshots inicial/final y bloque por referencia; conserva CBOR de serializaciones y evaluaciones. El proveedor no se usa para enviar y su método submitTx queda bloqueado cuando existe. No lee claves privadas.

## Verificaciones locales

9/9 pruebas nuevas (CBOR sintético, no evaluación Plutus), 62/62 pruebas del subconjunto local con sustituto Blake2b Python; sintaxis del driver verificada. No se dispone de Mesh SDK instalado en el entorno de auditoría, no se ejecutó el driver contra Blockfrost ni se verificó todavía la compatibilidad real de construcción. El script-data hash se comprueba en estructura, no se recalcula. El tamaño firmado es una estimación. H-08-B-01 sigue pendiente en el conciliador histórico. Sin conclusiones de saturación aún. Las lecturas REST explícitas no incluyen tráfico interno SDK, p95/p99 y concurrencia siguen pendientes. No se modifica ningún archivo histórico.

## Ejecución

Desde off-chain: `node --test experiments/tests/*.test.mjs` (194 esperadas si se preservó la suite de 185 y se incorporaron las nueve nuevas).

```bash
node experiments/preprod-saturation-pilot.mjs --evaluate-pilot \
  --plan preprod-saturation-plan-2026-12-11T20-56-05-308Z.json \
  --plan-sha 6fc8e2d755f0f678b5c1a7abae89e2ab1c6bdaf4b7183f0f2e2a390f5b9c87d5
```

Si el piloto falla, conservar evidencia y detenerse. Si pasa, auditar el JSON antes de habilitar el barrido completo.
