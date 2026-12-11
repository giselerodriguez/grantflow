# GF-PREPROD-P8-C-B — Invariantes financieras e identidad

Solo evaluación, preprod magic 1, mismo snapshot y control de P8-C-A. No firma, envío, faucet ni acceso a claves privadas. No modificar Aiken ni evidencias históricas.

| Caso | A | B | Pago | Identidad | Hipótesis |
|---|---:|---:|---:|---|---|
| Control | 2 | 4 | 6 | ORDER-003 | Aceptar |
| Exceso de compromiso | 5 | 1 | 6 | ORDER-003 | Rechazar: saldo A -1, custodia A4 (depósito técnico5) |
| Exceso de necesidad | 2 | 5 | 7 | ORDER-003 | Rechazar: aprobado6, pagado7 |
| Pago insuficiente | 2 | 4 | 5 | ORDER-003 | Rechazar: líneas6, pago5 |
| Identidad repetida | 2 | 4 | 6 | ORDER-001 | Rechazar: recibo existente, inserción inválida |
| Control final | 2 | 4 | 6 | ORDER-003 | Aceptar, CBOR idéntico |

Todos mantienen los dos firmantes requeridos y las entradas vigentes de P8-B. Se recalculan las identidades de contenido cuando corresponde, los estados sucesores y el cambio. La prueba de identidad repetida usa el predecesor ORDER-001 y su mismo identificador para el nuevo recibo, por lo que viola tanto el intervalo estricto como la unicidad de salida de recibo; no aísla una expresión Aiken. El exceso de compromiso implica saldo negativo y custodia menor al depósito. No confundir con un rechazo aislado de un único predicado.

El auditor verifica el CBOR entregado al evaluador frente a la variante definida: entradas, firmantes, referencias, salidas, datums, mint, conservación y redeemers. Las variantes que no lleguen a Plutus o no coincidan con el diseño se clasifican como inconclusas. Si una variante se construye exitosamente se detiene la serie de variantes y se conserva evidencia. Se repite el control final. El control inicial debe ser idéntico a P8-C-A. No se ejecuta ninguna liquidación.

## Ejecución

Desde `off-chain`:

```
node --test experiments/tests/preprod-financial-cases.test.mjs experiments/tests/preprod-security-settlement-audit.test.mjs
node experiments/preprod-security-financial-evaluation.mjs --evaluate-preprod
```

Solo ejecutar el segundo comando si pasan las 19 pruebas. Pasar terminal y JSON `preprod-security-financial-*.json`, incluso si el resultado es inconcluso. No repetir automáticamente.

## Verificación local y limitaciones

8 pruebas nuevas y 11 regresiones pasan con sustituto local de Noble basado en Python Blake2b. Fixture del control real P8-C-A. No se ejecutaron las variantes contra el evaluador MeshJS en este entorno. No se garantiza que el SDK construya datums negativos o dos salidas del mismo NFT; si impide la evaluación, se documenta como bloqueo experimental. Reutilización de módulos puros, transporte REST aún duplicado. No se midieron p95/p99 ni concurrencia ni SQL. No se alteran archivos históricos.
