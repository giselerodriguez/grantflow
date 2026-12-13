# GF-FIX-004D3 — Liquidación canónica V2

**Estado:** CANONICAL_OWNED_SETTLEMENT_ADMISSION_SYNTHETIC_VALIDATED. No desplegar.

Base experimental C2R (`2bd921d87b0f45568fd1d6d255c5d03a03e331f3`) con deltas D1 y D2 superpuestos. El runner exige el cierre D2. Blueprint C2R `4608735fd1c57f3c16a036cc9b4b04d9d9e212a4cb5eb2725837ec12d9af1348`. Sin modificación on-chain ni promoción.

## Contrato

Se mantienen los puntos de entrada V1 y se agregan `projectOwnedDualLedger`, `prepareOwnedDualLedgerTransaction` y `auditAndAdmitOwnedSettlement`. El modo V2 es explícito, sin autodetección ni fallback. Se decodifican los wrappers OwnedRoot y OwnedFinancial directamente en la frontera normalizada; se preserva el titular por referencia al construir sucesores y se genera OwnedOrder con titulares en el orden canónico de compromisos, acuerdos y necesidades. El registro y recibos mantienen su ABI y la firma exigida del propietario del nuevo recibo. Se reutiliza la misma proyección, composición económica y construcción de orden, sin crear otro motor AE o GM. La proyección matemática no incorpora titularidad técnica como capacidad financiera; la intención SP sí vincula los titulares de raíz y estados seleccionados. La autenticidad de emisión sigue pendiente.

La intención transaccional V2 incluye máximo fee positivo, slots, pagador, fondeo, colateral y referencias de Core y Settlement. Los scripts deben ser los dos aplicados de una instancia confiable; el servicio verifica la composición del manifiesto. El perfil no admite Maintenance ni otros scripts adicionales. La selección/observación de holders y su actualidad pertenecen al servicio, no se prueba inclusión mediante una huella. Sólo Preprod/testnet, un pagador enterprise, un colateral, raíz de lectura y dos holders V3. No se modifica el contenido histórico del recibo ni se considera su hash equivalente a la huella completa de la intención.

El auditor recibe observaciones y una huella previamente aceptada, no partes Mesh ni metadatos de build. Re-deriva la intención, compara semántica del CBOR real mediante primitivas compartidas con D2 y contrasta conservación aritmética global de ADA y NFT. Verifica exactamente la emisión de un recibo, retiro cero de Settlement, propósitos e índices, firmantes requeridos, datos, salidas, cambio, colateral, ventana, tamaños y script data hash. No autoriza firma o envío. No se acepta un CBOR con testigos de firma, datums witness o propósitos extra. El máximo de comisión se comprueba junto a tarifa escalonada y reservas explícitas.

Se reutiliza el gate F4C/F4D2: la ruta explícita V2 distingue TECHNICAL_READY_FOR_EVALUATION (NOT_RUN) de TECHNICAL_PRE_ADMITTED (LOCAL_SUCCESS). Rechazos cuantitativos no llaman al evaluador; errores de semántica lanzan excepción. Sólo tras evaluar el CBOR exacto con el conjunto privado de UTxOs resueltos se vuelve a aplicar el gate para emitir preadmisión. La cobertura de propósitos e índices debe ser exacta, consumo menor o igual al presupuesto declarado. El entorno, vector de costos, intención y unsigned quedan ligados; no son atestaciones independientes. El auxiliar tarifario compartido no constituye una segunda implementación independiente.

## Archivos históricos modificados

Se extienden dual-ledger-order.mjs, dual-ledger-transaction.mjs y dual-sp-admission.mjs manteniendo la ruta V1. Se extraen las primitivas semánticas de D2 sin cambiar sus algoritmos, hacia dual-cbor-semantics.mjs; dual-maintenance-admission.mjs importa estas primitivas. Los resúmenes históricos preservan hashes de la versión acreditada en sus commits; verificarlos contra esos commits, no contra fuentes posteriores intencionalmente modificadas. No alterar logs ni resúmenes previos.

## Evidencia de autoría

64 pruebas nuevas: tres equivalencias de partes y UTxOs, tres preadmisiones con SDK/hash/evaluador simulados y 58 casos adicionales/adversariales. Incluye permutación de observaciones, titular alterado en input o sucesor, wrapper ausente, Mint, Withdraw cruzado, referencias, testigos, CBOR duplicado, fee cap, reservas y mutación durante await. Encoder CBOR de prueba independiente; SHA-256 como doble explícito, no identidad real del ledger.

Regresiones ejecutadas por archivo: order 124, transaction 95, SP gate 81, mantenimiento D2 59, ledger admission 31 y mantenimiento D1 49. Total 503 pruebas aprobadas (incluye 64 nuevas). La suite de identidad real (4 vectores) no pudo iniciarse por falta de @noble/hashes y Mesh en autoría; debe acreditarse en WSL con las dependencias instaladas. No se ejecutó Mesh/Scalus real ni Aiken.

Runner dual-owned-settlement-check.mjs: fixture exclusivamente para observaciones sintéticas y comparación C2R; usa el constructor V2 y auditor nuevo. Verifica partes/recursos, cuerpo, script data hash, presupuestos individuales, importes, comisiones y propietario técnico según C2R. Se registran huellas unsigned nuevas (no hubo huella unsigned C2R), no se declara igualdad completa de CBOR histórica. Rechazo de reserva de memoria de una unidad por encima del margen sin nueva evaluación. Reserva cero y maxFee histórico sólo en laboratorio; no constituyen política de producto. Tres escenarios, ninguna repetición de publicaciones, registros o compilación.

## Restricciones y costos

Sin nuevas consultas externas en el constructor ni auditor. No hay SQL. Comparaciones por mapas y conjuntos acotados; el trabajo adicional es lineal salvo ordenamientos existentes; dos derivaciones de intención (constructor y auditor), no dos construcciones. Gate previo y posterior a una evaluación local final. Medir planificación/admisión; sin acreditación de p95/p99 ni nueva frontera de saturación. Sin nuevos recursos mutables; contención de raíz y acuerdos pendiente. Distributed-6 sigue cerca del límite. El código de Maintenance no se referencia ni cobra en liquidación; tarifa combinada observada 30.005 bytes, 463.290 lovelace. No se añade capital técnico. H01, autenticidad de observaciones y emisión, reservas operativas, ciclo de vida y cierre siguen pendientes. Sin firma, fase 1, envío, despliegue ni promoción.


## Resultado local

507 pruebas JavaScript aprobadas en ocho suites.
Incluyen 64 casos nuevos y 443 regresiones y vectores.

Tres liquidaciones canonicas V2 sinteticas aprobadas.
TECHNICAL_PRE_ADMITTED, sin issues, LOCAL_SUCCESS.

Tres cuerpos historicos C2R reproducidos.
33 presupuestos de redeemers identicos a C2R.
Principal, reconocimiento, titularidad y comisiones preservados.
Maintenance no participa de las liquidaciones.

Se registran por primera vez las huellas unsigned completas
de estas tres liquidaciones V2.
No se afirma igualdad historica del CBOR completo.

Comision escalonada contrastada mediante calculo independiente:
30005 bytes referenciados, 463290 lovelace.
Margen de comision: 136 lovelace en los tres escenarios.

40 outputs ordinarios y tres retornos de colateral contrastados
contra los minimos y tamanos reportados.

Tres rechazos EX_MEM_RESERVE antes de nueva evaluacion.
Una evaluacion final por escenario.
Sin incremento de consultas externas.

Distributed-6: memoria 17068245, margen 431755.
No se seleccionan reservas operativas.
No se revalida la frontera completa de saturacion.

Planificacion: 88.64 a 188.67 ms.
Construccion: 3803 a 5421 ms.
Admision: 285.36 a 420.58 ms.
No constituyen percentiles ni benchmark bajo concurrencia.

Sin cambios on-chain.
Cuatro fuentes compartidas modificadas, seis nuevas.
Evidencia historica preservada.

Pendientes: H01, autenticidad de observaciones,
alta autenticada, retiro terminal y cierre financiero.

Sin firma, envio, fase 1, despliegue ni promocion.

Evidencia: ../allocation/runs/GF-FIX-004D3-local-summary.json.
