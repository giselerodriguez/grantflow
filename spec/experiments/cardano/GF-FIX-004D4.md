# GF-FIX-004D4 — Auditoría posterior a firma V2 (H01)

**Estado:** CANONICAL_SIGNED_AUDIT_SYNTHETIC_VALIDATED. No desplegar.

## Alcance

No modifica Aiken, blueprint ni código económico. Se apoya en D2 y D3 para las ocho rutas de mantenimiento y las tres geometrías de liquidación V2. No habilita firma de wallets, envío, custodia, fase 1, selección de reservas de producción ni autenticidad de emisión.

## Contrato interno

`prepareSignedAudit(route, input, dependencies)` crea una sesión privada únicamente tras obtener `TECHNICAL_PRE_ADMITTED` y `LOCAL_SUCCESS` de los auditores canónicos. No acepta un veredicto positivo aportado por el cliente. El servicio debe suministrar los DTO normalizados, intención autorizada, parámetros, SDK, vector V3, evaluador y funciones criptográficas confiables. `blake` debe calcular Blake2b-256 y `keyHash` Blake2b-224 de la clave pública de 32 bytes; no usar truncamiento de Blake2b-512. La firma se verifica mediante Ed25519 de `node:crypto` sobre los 32 bytes del hash del body. No se confía en los testigos proporcionados por un constructor.

La sesión conserva una copia privada de la preadmisión, intención, contexto y recursos. El conjunto esperado de claves se contrasta también con el campo 14 del body auditado y el único pagador de los inputs de clave y colateral. Las copias devueltas al llamador no cambian esa evidencia.

`session.auditSigned(signedHex)` exige el envelope de cuatro elementos, `is_valid=true`, auxiliar nulo, identidad byte a byte del body y redeemers, exactamente los campos witness 0 y 5, en ese orden, cabeceras mínimas y conjunto vkey definido con tag 258. Cada vkey es un array definido de clave de 32 bytes y firma de 64 bytes. Rechaza bootstrap, datum, scripts adicionales, duplicados, claves ajenas o firmas inválidas. El orden entre vkeys válidas no importa. Perfil deliberadamente restrictivo: no soporta otras serializaciones de wallet aunque alguna sea válida en ledger. No normaliza ni reconstruye un body firmado.

Se mide tamaño firmado exacto y se recalcula fee integral (incluida tarifa escalonada) con los presupuestos y referencias acreditados. Debe cumplir la cota conservadora, reservas explícitas y máximo de fee consentido. Con menos de 24 claves, el incremento de tamaño esperado es `5+101*N`; con 24 a 64 es `6+101*N`. La cota previa `6+101*N` sigue siendo conservadora. El laboratorio exige un byte menos que la cota para sus once escenarios; no infiere esta diferencia para cualquier wallet.

## Reobservación obligatoria

Sólo tras validar estructura y firmas se invoca `observeCurrent({refs, registrationHashes, intentDigest})` una vez. Esta dependencia **interna y confiable** debe reobservar los UTxOs requeridos, la autorización aceptada, el contexto económico relevante, las referencias y el estado de las credenciales, además de slot, parámetros y modelos de costo en un punto consistente y suficientemente fresco. Contrato de respuesta:

- `slot`: entero observado, dentro de `[invalidBefore, invalidHereafter)`.
- `unspentRefs`: conjunto exacto de referencias solicitadas (`txHash#outputIndex`), incluyendo inputs, colateral y referencias de lectura/código.
- `rewardAccounts`: conjunto exacto de las credenciales requeridas, con `{hash, registered:true, rewardLovelace:0n}` para el perfil restrictivo de Withdraw cero. Sin credenciales para refund/top-up compromiso.
- `input`: DTO de construcción reobservado, con autorización y contexto de admisión actuales; debe reconstruir la misma intención y los mismos UTxOs conocidos, sin cambios de entorno, vector V3, reservas o slots.

No aceptar observaciones, veredictos ni dependencias ejecutables del cliente. La integración del lector real y las garantías de consistencia/frescura quedan pendientes: un objeto con `unspentRefs` no prueba existencia por sí mismo. Entre observación e inclusión hay riesgo de carrera y rollback; no se afirma atomicidad con el envío. Si se modifica cualquier elemento vinculado, se rechaza y se exige nueva propuesta cuando corresponda, construcción, auditoría/evaluación y firmas. No se recicla una autorización de otro cuerpo.

El resultado `SIGNED_TECHNICAL_AUDITED` no equivale a `ledgerPhase1` ni a autorización de envío. Al preservar el contexto de Plutus, los bytes de body y redeemers y la vigencia del entorno, no se repite Scalus por agregar vkeys. No se crea un endpoint HTTP ni un servicio de firma.

## Laboratorio

`dual-signed-audit.test.mjs`: 58 casos. Once rutas positivas con dobles explícitos de Mesh/Scalus y encoder independiente, firmas Ed25519 reales de Node; SHA-256 y su truncamiento son **dobles de hash exclusivamente de esta suite**. Incluye formas de CBOR no admitidas, manipulación de cuerpo/redeemers/testigos, firma ajena/corrupta, duplicados, credenciales/recompensas, reobservación obsoleta o alterada, reservas, mutación del veredicto expuesto y frontera de 64 claves.

`dual-signed-audit-check.mjs`: once escenarios con Mesh/Scalus y Blake2b-224/256 (dos vectores independientes Python por ejecución). Las claves se generan efímeramente en RAM, no se exportan ni registran. Se sustituyen identidades ficticias ANTES de derivar intención, propuesta (si aplica) y body. No hay igualdad de hashes con D2/D3; se conserva geometría y efectos económicos (principal, reconocimiento, suplementos), no las identidades de firmantes ficticios. Las cotas y comisiones se miden de nuevo. El máximo de comisión de laboratorio es el histórico + 100000 lovelace, explícito desde el principio, no se aumenta después de construir. Las reservas cero son experimentales.

La reobservación de UTxOs, registro, saldo de recompensas y slot es un doble sintético. Los únicos accesos reales del runner son los de parámetros/modelos (como en D2/D3); no se consulta ni utiliza wallet real. Se exige una evaluación local positiva, una reobservación sintética positiva y rechazo de firma corrupta antes de otra reobservación/evaluación. No se guarda CBOR firmado ni claves; sólo huellas, métricas y resultados. Nunca transmitir.

## Criterios técnicos

- Fan-out: mismo conjunto acotado de recursos; una llamada de reobservación por auditoría válida, no N consultas garantizadas por el módulo. El adaptador real deberá medir y evitar N+1.
- SQL: no aplica; latencias por etapa, sin p95/p99 ni conclusiones bajo concurrencia.
- Complejidad: parseo CBOR acotado, comprobación de firmas O(N) (hasta 64), comparación ordenada de referencias O(R log R), rederivación de intención reutilizada; no añade estado global mutable ni lock.
- Costos: no cambia código ni capital técnico; las firmas reales del perfil se miden por separado. No se cambia economía ni se presupone una nueva frontera de saturación.
- Pendientes: lector confiable real, integración de wallet/formatos compatibles y fase 1, autorización efectiva, emisión auténtica, retiro terminal y cierre. H01 sólo podrá acreditarse para el perfil sintético medido hasta contar con la integración real.


## Resultado local

58 pruebas JavaScript aprobadas.

Once auditorias posteriores a firma sintetica aprobadas.
Veinte testigos VKey Ed25519 aceptados.
Once firmas corruptas rechazadas.
Dos vectores Blake2b verificados por escenario.

Cuerpos y redeemers preservados durante la firma.
Nuevas identidades sinteticas respecto de D2/D3.
Geometria, principal, reconocimiento, suplementos,
presupuestos y comisiones historicos preservados.

Las once transacciones firmadas ocupan un byte menos
que la cota conservadora.
Margenes efectivos de fee: 75, 150 y 180 lovelace.
Comisiones contrastadas mediante calculo independiente.

Once evaluaciones locales previas y once reobservaciones
sinteticas. Ninguna evaluacion ni reobservacion adicional
ante las firmas corruptas.
86 referencias observadas acumuladas.
Ocho comprobaciones sinteticas de registro.

Auditoria posterior a firma: 9.30 a 49.56 ms.
Sin acreditacion de percentiles ni carga concurrente.

H01 acreditado experimentalmente para el perfil VKey
restringido. No implica compatibilidad universal de wallets.

FIX-004 completado dentro de su alcance experimental.
Sin cambios on-chain ni promocion a producto.

Pendientes: lector real y consistencia de observaciones,
fase 1, reservas operativas, autenticidad de emision,
consentimiento inicial, retiro terminal, cierre financiero
y disponibilidad efectiva de infraestructura.

Sin wallet real, envio, custodia ni despliegue.

Evidencia: ../allocation/runs/GF-FIX-004D4-local-summary.json.
