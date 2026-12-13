# GF-FIX-004B1 — Refund unitario sintético en Core

**Estado:** RECOVERY_TRANSITION_SYNTHETIC_CANDIDATE_VALIDATED. No desplegar.

Base: C5E seleccionado en C5G, F4D2 y auditoría FIX-004A con `GF-FIX-004A-adenda-01.md`. Esta etapa no sustituye el perfil acreditado ni incorpora otro motor de liquidación. El candidato `project_dual_recovery_probe` reutiliza exactamente las funciones Spend/Mint de C5E para liquidación y el mismo especialista, pero añade una rama Spend independiente de devolución. No modifica ningún archivo de validación histórico, el selector de perfiles, la ABI de los datums históricos, los codecs o AE/GM/SP.

## 1. Alcance B1 y transición a B2

El contrato conserva deliberadamente el datum histórico de compromiso y su depósito intacto; no deduce titularidad a partir de funder. La titularidad explícita requiere versionar los datums de raíz/compromiso/acuerdo/necesidad y adaptar su uso en liquidación, codecs y alta. Corresponde a B2 (dentro de FIX-004B), con nueva medición y consentimiento inicial especificado antes de custodia. No es admisible añadir campos sólo al refund o cambiar el titular retrospectivamente. Esta separación permite medir el costo de añadir la transición antes de cambiar toda la ABI. B1 no acredita emisión, Closing legítimo, retiro terminal, top-ups de estado ni recuperación de depósitos.

## 2. Contrato

Redeemer Spend candidato: alternativas 0 y 1 preservan estructura `ExecuteDualOrder(DualOrder)` y `FollowDualOrder(OutputReference)`; 2 = `RecoveryRefund(Int)` suplemento de pago en lovelace. El mint permanece `RecordDualOrder` exclusivamente; alta aún ausente. `DualRefundPayment` vincula dominio GRANTFLOW/DUAL/REFUND/V1, policy, referencia consumida, identificador y principal (suplemento no integra principal).

- Un compromiso exacto consumido; raíz exacta leída, vinculada al policy y agreement_hash del Core. Coincidencia de dirección completa, NFT derivado de semilla, datum inline y valor `S+T`; ausencia de referencia de código en estado. Raíz con PROJECT, contador positivo, fase Open o Closing, ventana del proyecto estructuralmente válida. No exigir vigencia de tasas/autoridad/reglas para devolución. Autenticidad de origen y contador pendientes del alta.
- Open: el límite inferior del rango real canónico alcanza el vencimiento propio. Closing: rango canónico y fase autenticada; la legitimidad del inicio de Closing depende de FIX-005. No equivale a habilitar cierre anticipado ni a introducir una facultad del operador.
- `C = D + R + S`, cantidades acotadas uint64, `S>0`, sucesor exacto `C'=C,D'=D,R'=R+S,S'=0`, mismo NFT, identidad, ventana y depósito. Segundo refund falla. No consumir raíz, acuerdo, necesidad ni registro; no modificar sus históricos o presupuestos. No acuñar/quemar.
- Una única salida protegida sucesora y un único pago etiquetado para policy/ref. Dirección enterprise del funder, valor ADA puro `S+suplemento`, datum inline exacto, sin script de referencia. Suplemento no negativo. Comisión y aporte adicionales proceden de financiación externa en fase 1; no hay firmas discrecionales del funder, autoridad o titular técnico requeridas por este predicado. Fondeo ordinario permitido; no otros inputs script, redeemers, certificados, withdraw, mint, voto, propuesta o campos de tesorería. La rama no depende de credencial ni código especialista.
- No se verifica min-ADA dentro del predicado Plutus: se verifica en la construcción/admisión, incluyendo eventual suplemento de salida y disponibilidad de sucesor. B1 no resuelve aumento del mínimo del sucesor; top-up preautorizado y retiro combinado siguen siendo bloqueantes antes de custodia.

## 3. Campaña

46 casos Aiken preparados en `grantflow/tests/dual_recovery_test`: transiciones positivas, conservación, identidad, intervalo, salida, propósitos y rechazo adversarial; incluido el cambio físico de referencia y equivalencia del redeemer seguidor histórico. Casos negativos usan `expect True = ...` dentro de prueba `fail`; los positivos evitan que una rama que siempre falla se considere válida. Compilar y ejecutar en WSL con Aiken v1.1.24, stdlib v4.0.0. Los ExUnits de la prueba unitaria incluyen el fixture y no equivalen al costo de una transacción real de devolución.

Laboratorio `dual-recovery-profile-check.mjs`: modos `size`, `publication`, `distributed-6`, sin firma/envío. Usa el blueprint de `on-chain/plutus.json` generado para el candidato; no sustituir `blueprint/plutus.json` de F4D2. Verifica que los scripts históricos aplicados conservan sus hashes, que el candidato es distinto y que su hash coincide entre cálculo independiente y Mesh. Mide bytes ledger individuales/combinados, margen al primer escalón y, por separado, publicación sintética del Core candidato con auditor histórico. El especialista no se vuelve a publicar en laboratorio porque exige identidad exacta con C5E. La regresión de liquidación Distributed-6 usa intención canónica y auditor existente bajo parámetros/cost models históricos iguales; no exige mismo hash de cuerpo o costo porque cambia la política. No ejecuta gate F4C ni calcula fee integral fuera de primer escalón. Si `fee_profile_supported:false`, no es error del lector de tamaños sino bloqueo de integración a resolver antes de promover candidato. Cualquier fallo de presupuesto, construcción o evaluación se conserva, no se ajustan fixtures para ocultarlo.

## 4. Auditoría y próximos pasos

Fan-out: refund unitario y raíz de lectura, sin consultas por acuerdo/necesidad/recibo. Costo SQL: ninguno en predicado. Latencia: sin evidencia todavía de p95/p99. Concurrencia: sin consumo de raíz; refund vs liquidación del mismo compromiso compiten por el mismo UTxO, no se prometen reintentos automáticos. Complejidad: número fijo de recorridos lineales de inputs/refs/outputs de la transacción, sin historia. Seguridad: predicado estructural y conservación; autenticidad de emisión, legitimidad de cierre, min-ADA/recuperación terminal y ledger pendientes. AC-26: medir publicación, tamaño combinado y ejecución, sin extender tarifas arbitrariamente. H01/H03/H04 y AC-25/27/28 permanecen vinculantes según adenda.

El entorno de autoría no dispone de Aiken ni Mesh. Se comprobó sintaxis JavaScript (`node --check`), integridad del delta y revisión estática de fuentes; no se ejecutó ninguna prueba Aiken ni simulación Mesh nueva. Los resultados locales deben documentarse sin confundir transición pura con garantía de custodia. NO DESPLEGAR.


## Resultado local

46/46 pruebas Aiken aprobadas. Compilacion sin errores
ni warnings.

Core candidato: 12222 bytes ledger.
Core historico: 9402 bytes ledger.
Especialista inalterado: 15931 bytes ledger.

Publicacion sintetica del Core candidato:
12489 bytes estimados con firma, margen 3895 bytes.
Deposito tecnico: 53581920 lovelace.

Regresion Distributed-6:
16829937 memoria, 7269812374 CPU, 11971 bytes estimados.
Comision: 2600968 lovelace.
Principal y reconocimiento historicos preservados.

Incrementos respecto de C5E:
132214 memoria, 27626353 CPU, 59609 lovelace de comision.

Tamano combinado: 28153 bytes ledger.
Excede el primer escalon tarifario en 2553 bytes.
El calculador F4D2 actual queda fuera de perfil.

Se preserva el blueprint historico de F4D2.
El candidato no se selecciona como perfil de producto.

### Intento fallido de medicion

La ejecucion size-20261213T000316Z fallo en la fase
identity con una asercion 0 !== 1.
No produjo medicion ni consultas externas.
Su causa raiz no fue determinada.

La ejecucion size-20261213T000437Z produjo una medicion
valida, coincidente con publicacion y Distributed-6.

Ambos archivos se preservan byte por byte.
El intento fallido no se contabiliza como medicion aprobada.

### Alcance

Las pruebas unitarias acreditan el predicado de refund
sobre fixtures sinteticos. La evaluacion de una transaccion
completa de refund permanece pendiente.

Titularidad tecnica, autenticidad de altas, top-ups,
retiro terminal, cierre legitimo y fase 1 pendientes.

Sin firma, envio ni despliegue.

Evidencia: ../allocation/runs/GF-FIX-004B1-local-summary.json.
