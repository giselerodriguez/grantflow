# GF-PREPROD-P8-A — Preparación del control de seguridad

**Estado:** implementación, pruebas puras locales y regresión del auditor previo; evaluación real pendiente. Este paso no es una prueba negativa Plutus ni un registro efectivo.

## Motivación

P7-E dejó ambas necesidades completamente satisfechas. Reutilizar sus entradas consumidas como control positivo en preprod confundiría rechazo de estado inexistente con rechazo de autorización. Se prepara una tercera necesidad de 6 ADA, EQUIPMENT-003, misma categoría y beneficiario, evidencia sintética SHA-256 de `GRANTFLOW/PREPROD/EQUIPMENT-003/EVIDENCE`. No se cambia Aiken ni se gasta capital financiero en este paso. La futura evaluación de seguridad usará una orden inédita con 2 ADA de A y 4 ADA de B, comparada con variantes sin una autoridad o con restricciones incumplidas; nunca se envían candidatos inválidos.

## Ejecución

Desde off-chain:

```bash
node --test experiments/tests/preprod-registry-interval.test.mjs experiments/tests/preprod-second-need-audit.test.mjs
node experiments/preprod-security-need-evaluation.mjs --evaluate-preprod
```

Se exige continuidad exacta con P7-E, P7-D, P5-A, P3, P2-A, P1 y blueprint. Usa Blockfrost preprod y compara los cuatro conjuntos activos contra P7-E. La nueva clave `18cffd6c5894709e355339bf06ad5f75a563afa50a45bc3a03b31e2f78b35045` precede a 002 y 001. Se consume únicamente el centinela REGISTRY y el fondo operativo A de 26.518529 ADA; PROJECT y reference script son referencias; colateral A 10 ADA. Se construyen centinela actualizado, nodo nuevo y NEED de 5 ADA cada uno; cambio 16.518529 ADA menos fee. Se reutiliza el auditor de segunda necesidad que parametriza datums y nombres; se registran serializaciones, dos evaluaciones y snapshots. No firma, envío, faucet, top-up ni lectura de claves privadas.

Si el candidato se audita y registra en otra etapa, habrá 13 estados, custodia 81 ADA (16 capital +65 depósitos), 24 ADA pagados, 6 ADA de necesidad pendiente. P8-A en sí conserva los 11 estados y no mueve fondos.

## Pruebas y límites

Ocho pruebas nuevas sobre fixture público real de P7-E (selección centinela, interior, final, duplicado, clave inválida, NFT repetido, nodo ausente, enlace alterado) y diez regresiones del módulo anterior pasaron localmente usando sustituto Blake2b Python. No se probó aquí el SDK/Blockfrost real. El selector usa índice de tokens y ordena claves; O(U + N log N) si U cuenta activos enumerados, N claves conocidas y se abstrae el costo de decodificar datums de longitud fija. Verifica la cadena de las identidades suministradas, no es un descubridor general de todas las obligaciones. Transporte REST aún duplicado. P8 posteriores deben diferenciar rechazo de construcción, fallo de script y validación de firmas; no atribuir fallos de evaluador sin evidencia. P9 se diseña aparte. No se autoriza ningún envío con este ZIP.
