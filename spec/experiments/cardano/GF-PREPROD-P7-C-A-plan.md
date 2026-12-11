# GF-PREPROD-P7-C-A — Evaluación de segunda necesidad

## Objetivo y límites

Construir y evaluar sin firmar ni enviar una nueva obligación EQUIPMENT-002 de 12 ADA bajo la misma policy. Mismo namespace, categoría y beneficiario de P6; evidencia económica sintética específica de esta necesidad. No se leen claves privadas ni se solicita faucet. No se modifica Aiken ni se reescribe un experimento previo.

La clave de EQUIPMENT-002 es `670219392709076eac7b3d6954f12841ae45c3ce5e4c21d1185d61b7f5fa5ea8`, menor que EQUIPMENT-001 (`ab21c18b938771128466c77ebf1630615eafb559bc6104c37a26d268a01bef9b`). Se comprueba la cadena inicial centinela -> 001 -> None y se construye centinela -> 002 -> 001 -> None. Solo se consume el centinela del registro, no el nodo previo 001. PROJECT es referencia. Se emiten dos NFT (nodo y necesidad), cada salida con 5 ADA técnicos. Fondos operativos del opener: cambio P6 #5 (42,745049 ADA). Colateral: P1 #2 (10 ADA). Reference script P3 #0. El nuevo candidato requiere solo al opener. Ocho estados vivos antes y después de esta fase sin envío; tras eventual P7-C-B se esperan diez estados, 78 ADA de custodia (28 principal + 50 depósitos técnicos), 12 ADA de obligación pendiente, pago anterior intacto.

## Estructura y ejecución

Se reutilizan las funciones de decodificación y comparación de datos de `lib/preprod-cofunding-audit.mjs`, ya instalado en P7-B-A. El nuevo módulo `lib/preprod-second-need-audit.mjs` separa identidades, transición local del registro y auditoría estructural del ejecutable de red. Pruebas de regresión con un fixture público de P5-A y casos de inserción intermedia y final, duplicado, clave inválida, token incorrecto y datum incorrecto.

```bash
cd ~/proyectos/grantflow/off-chain
node --test experiments/tests/preprod-second-need-audit.test.mjs
node experiments/preprod-second-need-evaluation.mjs --evaluate-preprod
```

Ejecutar la segunda orden solo si las diez pruebas pasan. Esperado: `built_pending_independent_audit`, `stateUnchanged:true`, `signed:false`, `submitted:false`, `interval:sentinel`. Entregar JSON `preprod-second-need-evaluation-*.json` y terminal. No firmar ni enviar todavía. Verificar las cuatro vistas de estado (opener, B, proyecto, receptor) antes y después, presupuestos de las dos evaluaciones, CBOR, identidades, conservación, referencias y comisión. Si parámetros o estados divergen, abortar y conservar la evidencia.

## Validación local y limitaciones

Diez pruebas satisfactorias ejecutadas localmente con Node 22.16 y sustituto de Noble basado en hashlib Blake2b de Python; no se empaqueta el sustituto. Sintaxis JavaScript comprobada. No hay ejecución de MeshJS/Blockfrost en el entorno de preparación. El fixture histórico verifica el auditor contra P5-A; no es una evaluación del candidato nuevo. Selección del intervalo específica de la cadena de dos nodos: no es todavía un buscador genérico de registro. Se conservan funciones REST e instrumentación de P5 con duplicaciones pendientes de refactorización; las dependencias históricas no se modifican. No se estiman p95/p99.
