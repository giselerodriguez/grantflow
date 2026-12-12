# GF-FIX-003F4B — Correspondencia de estados y orden dual off-chain

**Estado:** CANONICAL_ORDER_INTENT_VALIDATED. No desplegar.

## Alcance

Se conserva C5E como único destino computacional de integración; no se cambian
validadores, dependencias ni selectores experimentales. F4B implementa la frontera
pura de observaciones normalizadas y la derivación de la intención transaccional.
No acredita emisión única, existencia, finalidad, vigencia ni disponibilidad de
UTxOs. El lector de confianza debe proporcionar datos íntegros y coherentes con
la política y los parámetros inmutables de la instancia; no aceptar este DTO
como una afirmación de un cliente HTTP. No se consulta el ledger aquí.

## Contrato y referencias

`projectObservedDual(observed, config, hashData)` devuelve snapshot y proyección.
`prepareObservedDualOrder(observed, config, hashData, proposal, receipt)` vuelve
a derivar desde la observación y contrasta el contexto de la propuesta. No
confía en estados sucesores, residuales, pagos ni firmantes aportados por AE.

- `observed`: `{root, financial, txWindow, selectedFull}`.
- Cada UTxO normalizado: `{ref:{txHash,outputIndex}, address, amount,
  datum:{type:'inline',data}, referenceScript:null}`. Address es hex de los
  bytes completos Shelley (no sólo credencial), amount es una lista de pares
  `{unit,quantity:bigint}`. No acepta objetos ejecutables/Proxy.
- Configuración de confianza: `{policy,agreementHash,projectSeed,networkId}`.
  La política debe derivarse del Core aplicado con el especialista seleccionado
  en la integración F4D. No son campos libres de la solicitud.
- `hashData`: dependencia de confianza Blake2b-256 sobre `cbor.serialise` de
  Data Aiken. F4B prueba la composición con el mismo doble de hash de F4A;
  el adaptador real, incluyendo CBOR y bignums, debe acreditarse en F4D.
- `receipt`: `{predecessor,orderId,technicalDeposit,depositOwner}`. El ID debe
  conservarse al reconstruir una misma orden; el predecessor es una observación
  del registro, no parte del problema matemático.

El contrato histórico `dual-snapshot/v1` mantiene referencias distintas. La
extensión `dual-snapshot/root-bound-v2` liga proyecto y tasa a la misma raíz y
utiliza como `authorization.ref` el menor ref textual de las necesidades
observadas. Es sólo un ancla de compatibilidad para el contexto común, NO una
referencia independiente ni una autorización global procedente de esa necesidad.
Los límites, identidad y evidencias de cada autorización proceden de su datum
individual. F1/F2A requieren versión, evidencia y ventana comunes: no se inventan
intersecciones ni versiones. Una observación de contextos distintos se rechaza;
la selección de un contexto homogéneo corresponde a integración/GM, no a AE.
Sin necesidades no se construye una orden. No se amplía el contrato económico.

Cada referencia física de estado es única. Se comprueban dirección completa,
NFT exacto, depósito, ausencia de script de referencia, datum inline, semilla
original de compromiso, conservación nominal, vínculo de proyecto y acuerdo,
residual de autorización y ventanas mediante los modelos existentes. Se deriva
el NFT mediante los dominios Aiken. Un datum válido no es evidencia de que
existe una salida real: los codecs y estas comprobaciones no reemplazan ledger.

## Intención resultante

Se reutiliza `composeAuthorizedSettlement`, no se ejecuta AE dentro de SP.
Se deriva el conjunto tocado, preservando el resto. Se ordena por identidad para
el lote y por (hash, índice numérico) para referencias de inputs. Se generan
Data de ancla y seguidores, Mint real +1 del recibo, Withdraw cero, hash de
contenido, sucesores exactos de compromisos/acuerdos/necesidades, predecesor e
inserción del registro, pagos etiquetados y conjunto de firmas requeridas.
No se asignan referencias de outputs ficticias. Se conserva depósito/propietario
anterior. No se comprueba posesión de claves ni se obtiene firmas. La raíz es
referencia de lectura y nunca un input consumido por esta intención.

## Concurrencia y costes

Compartir la raíz no serializa lectores. Consumirla en una actualización puede
invalidar físicamente transacciones pendientes: exige nueva observación y
proyección, no implica revocación automática de autorizaciones. Las colisiones
por compromisos, acuerdos, necesidades y predecesor del registro sí requieren
tratamiento de contención. No se introducen locks ni reintentos automáticos.
Mapas locales para refs y tokens, recorrido lineal de observación más ordenación
canónica; se conservan cotas F1 y máximo 16 líneas por orden indivisa. El coste
de composición económica sigue siendo el de los módulos reutilizados. Cero SQL,
red o llamadas al proveedor en F4B. p95/p99 y fan-out del lector quedan pendientes.

## Evidencia de autoría

124 pruebas nuevas: 83 equivalencias de Data, sucesores y redeemers sobre los
fixtures históricos y 41 pruebas adicionales (incluida integración con AE,
referencias numéricas, preservación histórica, adversariales y obsolescencia).
Regresiones por separado: proyección 68, composición 83, autorización 40,
codecs 94. Total de autoría 409 PASS. Sin tests Aiken ni evaluación Mesh.

## Pendientes

F4C: gate SP de presupuesto efectivo, min-ADA, tamaño, ExUnits, comisión y
colateral. No asumir capacidad universal por número de líneas; no dividir
necesidades indivisibles ni cambiar pagos para satisfacer min-ADA.
F4D: lector/normalizador y adaptador hash/CBOR real, vinculación de instancia,
constructor Mesh y pruebas transaccionales. Sin firma ni envío en F4B.
Recuperación de depósitos, cierre financiero, fase 1, procedencia y admisión
real pendientes. Las variantes descartadas se conservan hasta consolidación
final y salen de las rutas activas del producto en FIX-006.


## Resultado local

409/409 pruebas aprobadas:

- Constructor canonico: 124/124.
- Proyeccion economica: 68/68.
- Composicion financiera: 83/83.
- Autorizacion: 40/40.
- Codecs F4A: 94/94.

Identidad de los cinco archivos del delta verificada.
83 equivalencias historicas de Data, sucesores, pagos,
recibos, redeemers y firmantes preservadas.

Se acredita correspondencia de estados normalizados y
derivacion de la intencion transaccional. No se acredita
existencia, emision unica, finalidad ni vigencia de UTxOs.

Proyecto y tasa comparten la referencia fisica de la raiz.
Las autorizaciones individuales proceden de sus necesidades.
La obsolescencia fisica no implica revocacion economica.

Blueprint inalterado. Sin cambios on-chain ni dependencias.
Sin consultas externas, SQL, firma, envio ni fase 1.

La admision por presupuesto efectivo corresponde a F4C.
La vinculacion criptografica real y construccion Mesh
corresponden a F4D.

Se preservan las variantes experimentales hasta FIX-006.

Evidencia: runs/GF-FIX-003F4B-local-summary.json.
