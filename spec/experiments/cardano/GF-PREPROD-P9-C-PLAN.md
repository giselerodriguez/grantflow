# GF-PREPROD-P9-C — Plan de saturación (fase offline)

## Objetivo
Congelar una matriz de escenarios alternativos sobre el estado conciliado 10-B antes de construir o evaluar candidatos. No constituye una evaluación Plutus, ni un resultado de capacidad del ledger. No hay llamadas REST, firmas, envíos, lectura de claves privadas ni faucet. Cada caso parte de la misma base, no se acumulan pagos hipotéticos.

Base SHA-256 `ec9007b6b8988612f7ee1b647a17897dbe1c5cade09ce4ba7e2ace596c61ed75`, 38 estados y 58 UTxOs en nueve conjuntos. Siete compromisos con saldos C–G 40 ADA cada uno, B 12, A 4. Diez necesidades nuevas de 10 ADA y EQUIPMENT-003 de 6 ADA pendientes. Total disponible 216 ADA; demanda 106 ADA. Infraestructura A 145,183499 ADA, colateral 10 ADA y reference script preservado.

## Diseño fijo
- 29 matrices de GF-CARDANO-012D-R2 (comparación de las formas de la matriz, no equivalencia exacta del contexto del ledger).
- Ocho extensiones: C1-N11-L11, C4-N5-L15, C5-N6-L9, C5-N6-L11, C6-N6-L6, C6-N7-L7, C7-N7-L7, C7-N11-L11.
- Selección determinista: compromisos C,D,E,F,G,B,A; necesidades en orden de P9-B y EQUIPMENT-003 al final. Cada línea 2 ADA; todos los participantes activos y sin pares duplicados. 356 líneas hipotéticas entre 37 casos; no se suman sus pagos como una operación real. Límite experimental 16 líneas, no se afirma límite contractual universal.
- Mismo nombre de orden alternativo `ORDER-SAT-P9C`, ID `a7398dbd96f3403b5c1d3551a288ae77f4514cb911f86b346836bbed32cb7eb2`; predecesor ORDERS de P7-E#3. Recibo derivado y ausente en el estado base. El contenido económico se derivará por caso al construir la transacción. Firmantes esperados deduplicados, A es pagador operativo y puede ser también financiador.
- El planificador valida capacidades y produce JSON determinista. No construye transacciones ni implementa AE o GM.

## Uso
Desde off-chain:

```bash
node --test experiments/tests/*.test.mjs
node experiments/preprod-saturation-plan.mjs --plan-offline
```

Se requiere el JSON original de 10-B en `spec/experiments/cardano/runs`. La prueba de integración lo utiliza y falla si está ausente o modificado. Salida esperada: 37 escenarios, 7 compromisos, 11 necesidades; SHA del JSON del plan `6fc8e2d755f0f678b5c1a7abae89e2ab1c6bdaf4b7183f0f2e2a390f5b9c87d5`. El archivo de salida no se sobrescribe.

## Validación local
53/53 pruebas (46 existentes + 7 nuevas). Python comprobó independientemente capacidades de los 37 casos usando datums de 10-B, cantidades y firmantes. Las primeras 29 matrices son exactamente iguales a las matrices archivadas de 012D-R2. Blake2b local JS usa un sustituto Python; no usar duración local como benchmark. Sin cambios en archivos históricos.

## Siguiente ejecución de red (no incluida)
Implementar el driver de evaluación sobre Blockfrost preprod, reutilizando la lógica transaccional de 012D-R2 y el transporte y auditoría de preprod. Debe verificar parámetros, blueprint, nueve conjuntos vivos antes y después, identidades y referencia; capturar candidatos, presupuestos, tamaño firmado estimado, comisiones, serializaciones, fan-out y latencia; distinguir éxito de construcción, exceso de presupuesto en guard local y error del proveedor. No firmar ni enviar. No se presume que las 37 formas construyan o evalúen con éxito. No atribuir diferencias únicamente a red o topología: cambian identidades, contexto, orden de UTxOs y parámetros entre devnet y preprod. C1–C5 usan cinco compromisos de 40 ADA; los casos de seis/siete usan también B/A con capacidades distintas. No modificar diseño retrospectivamente en función de resultados sin versionar.
