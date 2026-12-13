# GF-FIX-004B2 — ABI de titularidad técnica explícita

**Estado:** OWNED_ABI_SYNTHETIC_VALIDATED_PUBLICATION_BLOCKED. No desplegar.

## 1. Base y alcance

Base inspeccionada: snapshot `692a1370ea8351d3071868dc1482c67404b6f3df` y delta B1 de autoría, cuya consolidación local fue confirmada por la usuaria. No se dispone del nuevo hash de HEAD ni de sus blobs de cierre. C5E y B1 conservan sus validadores; no se modifican sus datums, redeemers, selectores ni evidencias. La nueva pareja tiene identidad propia. La medición exige recomputar y comparar los hashes históricos de C5E y B1 antes de medirla.

Se incorpora la titularidad técnica de raíz, compromiso, acuerdo y necesidad sin duplicar la aritmética económica ni incorporar un segundo AE. Registro y recibo conservan `DualOrderNode` y sus reglas de titularidad existentes. Se reutilizan composición autorizada resolved, constructores de outputs, hash de orden, registro, pagos y conservación de refund. En dos módulos históricos sólo se exportan auxiliares existentes, sin modificar sus cuerpos. La identidad compilada deberá comprobarse localmente. La lógica de acoplamiento Mint/Withdraw y la validación estructural de refund se adaptan al nuevo ABI como candidato; no se crean rutas activas de producto.

## 2. ABI v2

`OwnedDatum` tiene dos alternativas:

| Alternativa | Campos | Payload |
|---|---|---|
| 0 — OwnedRoot | payload, deposit_owner | DualProjectContext histórico |
| 1 — OwnedFinancial | payload, deposit_owner | DualFinancialDatum histórico |

`deposit_owner` es el hash de una clave de verificación de 28 bytes. No se infiere de funder, recipient, order_authority ni del pagador. El payload Data queda ligado a su tipo y contenido mediante la igualdad del Output reconstruido. Los codecs JS reutilizan los codecs económicos F4A y comprueban estructura y titular explícito; no certifican procedencia. No existe migración implícita V1→V2. El laboratorio envuelve únicamente fixtures nuevos sintéticos.

`OwnedSpendAction`: alternativa 0 `OwnedExecute(OwnedOrder)`, alternativa 1 `OwnedFollow(OutputReference)`, alternativa 2 `OwnedRefund(Int)`. El `OwnedOrder` es un registro de tres campos: `order` histórico, `root_owner`, `owners`. El último contiene exactamente un titular por compromiso, acuerdo y necesidad, en ese orden y en el orden canónico de cada lista. Los mismos titulares se aplican a las salidas esperadas y se autentican comparando los outputs completos de entrada y salida. La lista no es una lista de acreedores del mismo estado; un mismo titular puede poseer depósitos de varios estados. Los estados de registro/recibo no pertenecen a esa lista.

El hash económico histórico continúa ligado a referencias físicas, contexto, orden y líneas; las referencias determinan los UTxO con sus titulares. No se considera un hash independiente de titularidad ni prueba de autenticidad de observaciones. El adaptador de producto deberá observar y vincular datums v2 efectivos en su propio contexto y no aceptar titulares arbitrarios del cliente (H03). Los codecs y el laboratorio no sustituyen esa futura integración.

## 3. Transiciones

Mint verifica raíz exacta v2, autoridad económica, ancla/seguidores, recibo y pagos, usando los predicados históricos. Withdraw recompone los efectos autorizados y compara pares de outputs completos (dirección, valor, datum, script de referencia), cardinalidad, unicidad de tokens y referencias. Un titular declarado en el redeemer sólo es válido si coincide con ambos extremos. No se requiere su firma para conservar su derecho técnico. La raíz se lee, no se consume.

Refund v2 mantiene la elegibilidad de B1, devuelve íntegramente el saldo al financiador autenticado, preserva histórico y depósito y conserva exactamente su titular. No usa especialista, Mint, autorización económica, cotización ni AE. No permite cambio de titular, variación de depósito ni consumo de otros estados protegidos. La raíz debe ser v2. El suplemento de la salida de pago conserva el significado B1 y no es top-up de estado. No se han incorporado nuevas facultades de cierre.

Alta futura: la función `owner_accepts_creation` expresa el consentimiento puntual de la clave técnica sobre la transacción de alta. Es un predicado auxiliar probado de forma sintética; **no hay handler de alta**, ni se verifica todavía emisión única, origen de fondos o compromiso contractual inicial. El futuro handler debe autenticar titular, importe, destino y aceptación de las reglas v2, incluyendo la preautorización de incrementos de depósito sin cambiar titular. El aportante de top-up no adquiere un crédito; su consentimiento debe quedar acreditado. Los top-ups de estado, cambio de titular y retiro terminal no se habilitan aquí. No se impone una firma futura del titular para ejercer derechos preexistentes. AC-17/18/20/21/24/25/27 permanecen pendientes según su etapa.

## 4. Evidencia y controles

Preparadas 23 pruebas Aiken en `dual_owned_profile_test.ak`: liquidación con titulares distintos sin firmas técnicas futuras, permutación, raíz y redeemer históricos, cardinalidad y orden de titulares, cambio de titular de cada estado, modificación conjunta de redeemer y sucesor, inputs/outputs legacy, consentimiento puntual de alta, refund vencido, refund anticipado, titular inválido y modificación de depósito. Son fixtures sintéticos; no prueban alta ni fase 1.

Autoría Node 22.16.0: 100/100 pruebas nuevas (83 equivalencias de contenido económico normalizado, 14 controles de codec y 3 construcciones con doble de SDK), 95/95 regresiones del constructor histórico tras adaptar la función de laboratorio. Doble SHA-256 y serialización de argumentos no acreditan BLAKE2b, Mesh ni Plutus. Aiken y Mesh no instalados en el entorno de autoría; ejecución real pendiente en WSL.

Laboratorio `dual-owned-profile-check.mjs`: blueprint separado de candidato; identidad histórica C5E/B1; tamaño ledger/transporte y combinado (H02), publicaciones sintéticas individuales y liquidaciones Distributed-6, Full-4, Recipients-5. No se cambia el blueprint acreditado de F4D2. Si bytes brutos impiden publicación o la cota firmada excede el máximo, registra clasificación negativa, no PASS. Un fallo no clasificado detiene esa ejecución. La regresión compara presupuestos sólo con parámetros y cost models históricos iguales. No exige hash de transacción igual entre políticas distintas. No utiliza F4C/F4D2 con evidencia simulada ni fuera del perfil tarifario. La evaluación completa de refund permanece pendiente en D; el nuevo laboratorio sólo mide liquidación.

Línea base: C5E Core 9.402 y especialista 15.931 bytes ledger; B1 Core 12.222, combinado 28.153. Publicación B1 cota 12.489, margen 3.895; especialista C5E cota 16.198, margen 186. El candidato puede exceder el límite de publicación o de ejecución. No se promueve sin evidencia. Extensión de escalones tarifarios pendiente. No se presume que el nuevo código sea compatible con el presupuesto de F4D2. La eventual publicación, registro, recuperación de depósitos y fase 1 siguen pendientes.

## 5. Auditoría técnica

Fan-out del laboratorio: mismas lecturas REST genesis/epochs y una llamada chain para cada escenario, a verificar; no lecturas por estado. SQL: sin consultas. Latencia: medición local por ejecución, sin percentiles. Concurrencia: raíz de lectura y consumo de estados afectados; no nuevos locks ni contador global. Complejidad: se preserva la composición resolved y la comparación emparejada C5E; la lista de titulares es O(n) en bytes y recorrido, la pertenencia por estado conserva la complejidad de comparación histórica, no se afirma linealidad de todo el validador. El nuevo ABI añade bytes y posibles costos de igualdad y decodificación; medir antes de optimizar. Mantenibilidad: una composición económica; adaptaciones de acoplamiento histórico se conservarán como evidencia hasta FIX-006, no como producto paralelo.

No hay firma, envío, custodia real, ledger phase 1 ni promoción del candidato. No se resuelven H01/H03/H04 con este incremento. FIX-004C/D y FIX-005 continúan abiertos.


## Resultado local

195/195 pruebas JavaScript y 23/23 pruebas Aiken.
Compilacion sin errores ni warnings.
Identidades historicas C5E y B1 preservadas.

Core candidato: 12713 bytes ledger.
Especialista candidato: 16182 bytes ledger.
Tamano combinado: 28895 bytes ledger.

Publicacion sintetica Core aprobada:
12980 bytes estimados, margen 3404 bytes.
Deposito tecnico: 55698130 lovelace.

Publicacion especialista rechazada por Mesh:
16425 bytes frente al limite de 16384.
No se completo su auditoria de publicacion.

| Escenario | Memoria | CPU | Bytes estimados | Fee lovelace |
|---|---:|---:|---:|---:|
| Distributed-6 | 17216877 | 7423802015 | 12519 | 2671865 |
| Full-4 | 14977297 | 6822534319 | 10736 | 2419650 |
| Recipients-5 | 15857204 | 6809969840 | 11782 | 2516727 |

Tres liquidaciones sinteticas aprobadas.
Principal e importes reconocidos preservados.
Sin incremento de lecturas externas.

Distributed-6 conserva 283123 unidades de memoria.
No se acreditan nuevas fronteras de saturacion.

H02: el tamano combinado excede el primer escalon
tarifario en 3295 bytes. F4D2 queda fuera de perfil.

Se requiere FIX-004B2R para resolver publicabilidad
y revisar el presupuesto computacional, sin eliminar
las comprobaciones de titularidad.

No se promueve el candidato.
No se acredita custodia, alta autenticada, refund
transaccional completo ni retiro terminal.

Sin firma, envio, fase 1 ni despliegue.

Evidencia: ../allocation/runs/GF-FIX-004B2-local-summary.json.
