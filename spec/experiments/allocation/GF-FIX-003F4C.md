# GF-FIX-003F4C — Gate SP de admisión técnica preliminar

**Estado:** TECHNICAL_ADMISSION_GATE_VALIDATED. No desplegar.

## Alcance y frontera de confianza

`off-chain/coordination/dual-sp-admission.mjs` es un gate puro. No ejecuta AE,
no concede autorizaciones GM, no reconstruye ni modifica una orden F4B, no
consulta proveedores, no decodifica CBOR, no firma ni envía. Sólo acepta DTOs
internos obtenidos de componentes de confianza; no exponer esta API directamente
como endpoint que acepte evidencia o parámetros de clientes.

`admitDualSettlement(intent, cborHex, evidence, environment, policy)` requiere:

- `intent`: salida íntegra de `prepareObservedDualOrder` (dual-ledger-order/v1).
- `cborHex`: transacción exacta sin firmar, hex minúsculo, aún no autentica CBOR.
- `environment`: `{networkMagic,parameters,costModels}`; los 14 parámetros
  normalizados por el comparador REST/Mesh existente y huellas por ejecución.
  La procedencia y actualidad del entorno las establece el adaptador F4D.
- `policy`: `{reserveBytes,reserveMem,reserveSteps}`, bigint no negativos,
  estrictamente inferiores a sus límites. Sin defaults ni reserva elegida para
  producto. Cero significa explícitamente sin margen adicional.
- `evidence`: resultado interno del futuro adaptador F4D. Campos exactos:
  `intentDigest`, `unsignedDigest`, `environmentDigest` (helpers exportados),
  `bodyHash` (hash real del cuerpo, a comprobar en F4D), `evaluation` igual a
  `LOCAL_SUCCESS`, `semanticAudit` true, `witnessMode` igual a `VKEY_ONLY`,
  `witnessKeyHashes` (conjunto de hashes de claves necesarias, incluidos
  pagador y propietarios de colateral, sin duplicados), `fundingRefs` (una),
  `referenceRefs` (raíz, core y especialista), `budgets` (un registro
  `{purpose,ref,mem,steps}` por Spend/Mint/Withdraw, ref null en estos dos
  últimos), `outputs` (métricas `{coin,minCoin,valueBytes}` en el orden de
  intención y opcionalmente una salida de cambio al final), `fee`,
  `minimumFee`, `referenceScriptBytes`, `collateral` (`inputs` con `{ref,coin}`,
  `total`, `return` null o métricas de salida). Cantidades y ExUnits bigint;
  tamaños de Value serializado en bytes como enteros Number seguros.

El adaptador debe verificar antes de construir evidencia: cuerpo completo,
script data hash, identidad de scripts aplicados, referencias reales, datum,
activos, destinatarios, conservación de valor, mint, redeemers y ventanas;
correspondencia de outputs por índice, testigos vkey requeridos incluidos
pagador/colateral y ausencia de otros testigos; ExUnits asignados al CBOR
exacto y ejecución local exitosa. Debe obtener mínimos de ADA de cada salida
real (incluido retorno), tamaños de Value, bytes ledger de scripts referidos
según reglas del ledger y mínimo integral de comisión. Colateral limitado a
ADA puro para esta integración. Esas comprobaciones NO se acreditan con
booleans ni hashes suministrados por un cliente. Un hash de bytes no prueba
contenido, finalidad ni ejecución. No se presupone que Mesh provea todavía
todas estas mediciones por una sola API.

La identidad del entorno, intención y bytes exactos se contrasta por SHA-256
con serialización tipada determinista para DTOs; no es hash de Data Aiken ni
ID de transacción. Se liga además el dictamen a la política y evidencia. No
hay autenticación criptográfica de la evidencia: es una frontera interna de
confianza. No aceptar Proxy, ciclos ni objetos ejecutables; usar sólo DTOs
acotados. No reutilizar un dictamen después de cualquier modificación del CBOR,
contexto, parámetros, evidencia o política. La vigencia real y validación antes
de firma/envío quedan fuera del gate.

## Controles

- Cota de tamaño firmado = bytes sin firma + 16 + 110 por cada vkey distinto,
  fórmula conservadora del laboratorio para el perfil de testigos indicado.
  El adaptador debe acreditar su aplicabilidad; no es un tamaño firmado medido.
- Memoria y CPU agregadas de todos los redeemers esperados, sin omisiones,
  duplicaciones ni referencias ajenas. Límite protocolario y reserva por separado.
- Coin >= mínimo de salida, Value <= max_val_size; no aumentar pagos ni usar
  principal para satisfacer el mínimo. Coin de salidas de intención idéntico.
- Fee >= minimumFee integral de confianza, calculado para la cota firmada
  conservadora. Comprobación independiente: a*bytes+b + techo de suma de
  precios de ExUnits + techo de tarifa base de referencias. Aritmética racional
  bigint, sin float. No implementa escalones completos de referencia ni valida
  el mínimo integral del ledger por sí sola. El criterio conservador puede
  rechazar una tx que cabría con testigos reales. Si el builder debe ajustar fee,
  construir, evaluar y auditar de nuevo; no modificar CBOR después del dictamen.
- Total colateral >= techo(fee*collateral_percent/100); cantidad de entradas,
  disjunción de todos los inputs y referencias, conservación del retorno,
  mínimo ADA y tamaño de Value del retorno. No se reserva ni consume colateral.

`AdmissionEvidenceError` señala contrato/evidencia inválida; no es un rechazo
matemático o GM. `TECHNICAL_REJECTED` contiene causas técnicas explícitas;
`TECHNICAL_PRE_ADMITTED` sólo indica que los controles locales pasaron sobre
la evidencia proporcionada. No repara pagos ni divide órdenes. Si el evaluador
no puede construir por ExUnits, F4D debe clasificar esa falla por separado sin
fabricar un CBOR ni marcar LOCAL_SUCCESS. Ambos dictámenes llevan `signed:false`,
`submitted:false`, `ledgerPhase1:false`, `deployable:false`.

## Costes y pruebas

Cero consultas externas, SQL, locks o reintentos. Recorridos de inputs,
redeemers y outputs con conjuntos; serialización de DTOs proporcional al tamaño
más ordenación de claves, hash lineal en bytes. No estimar p95/p99 a partir de
una suite local. No nuevos perfiles, validadores ni dependencias. Se preserva
la independencia AE/GM/SP y las variantes experimentales hasta FIX-006.

79 pruebas de autoría: evidencia ligada, malformaciones, límites exactos y
reservas, min-ADA, Value, fee racional, colateral, inmutabilidad, siete
fronteras C5G con métricas simuladas y una integración real AE/F4B con doble de
hash. Los bytes usados NO son CBOR Cardano; los mínimos y evidencia son dobles.
No se reevalúa C5G ni se acredita que las fees históricas cumplan la nueva cota.
La reserva de 200000 de memoria se usa sólo como ejemplo de prueba. F4D queda
pendiente para la construcción, auditoría y evaluación Mesh reales, fee
integral, autenticidad y disponibilidad de estados. Publicación inicial del
especialista (186 B de margen), titularidad y recuperación del capital técnico
(69567710 lovelace del especialista), desregistro, concurrencia y fase 1 siguen
pendientes. No desplegar.


## Resultado local

79/79 pruebas aprobadas. Sin fallos, omisiones ni cancelaciones.
Identidad de los cuatro archivos del delta verificada.
Blueprint inalterado.

El gate distingue evidencia invalida, rechazo tecnico
y preadmision tecnica. No modifica importes, asignaciones,
autorizaciones ni sucesores financieros.

Los presupuestos se verifican mediante aritmetica exacta.
Las reservas operativas son obligatoriamente explicitas;
no se establece todavia una politica de producto.

Los casos derivados de C5G utilizan evidencia simulada.
No constituyen nuevas evaluaciones Plutus.

F4C acredita el comportamiento local del gate, no la
autenticidad de las mediciones aportadas por el adaptador.

La vinculacion criptografica real, construccion Mesh,
auditoria CBOR y medicion integral de comisiones
corresponden a F4D.

Sin consultas externas, SQL, firma, envio ni fase 1.
Publicacion, recuperacion, cierre financiero y concurrencia
permanecen pendientes.

Evidencia: runs/GF-FIX-003F4C-local-summary.json.
