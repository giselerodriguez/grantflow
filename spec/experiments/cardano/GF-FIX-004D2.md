# GF-FIX-004D2 — Admisión canónica de mantenimiento V2

**Estado:** CANONICAL_MAINTENANCE_ADMISSION_SYNTHETIC_VALIDATED. No desplegar.

Base: FIX-004D1 sobre C2R (`2bd921d87b0f45568fd1d6d255c5d03a03e331f3` es el snapshot C2R; el cierre D1 se exige durante el laboratorio). Blueprint C2R 4608735fd1c57f3c16a036cc9b4b04d9d9e212a4cb5eb2725837ec12d9af1348. Sin cambios on-chain ni promoción.

## Contrato

`auditAndAdmitMaintenance(input, deps)` es exclusivamente interno al servicio. Recibe observaciones normalizadas, configuración aplicada, petición, slots, scripts, holders, parámetros Mesh, entorno normalizado, vector V3, reservas explícitas, CBOR unsigned y la huella de la intención previamente aceptada. No recibe un plan construido ni un dictamen del cliente. No acredita que la aceptación sea firmada; el servicio deberá obtenerla y conservarla. Los proveedores, SDK, función de tiempo, hash y evaluador deben ser confiables; no se aceptan desde HTTP.

Se vuelve a derivar D1 y resolver los UTxOs para evaluación. Se reutilizan los auxiliares de intención/transportes y tarifas, no las partes Mesh construidas como evidencia semántica. El auditor compara el CBOR efectivo por medio de spans acotados: envoltorio, campos permitidos, entradas y referencias exactas, orden de TxIn, slots, signers, cero o un retiro de la credencial exacta, NFT y datums completos, cambio, retorno y total de colateral, propósitos, índices, datos y ExUnits. Rechaza Mint, Cert, propósitos extra, claves duplicadas y testigos ajenos al perfil unsigned. Comprueba conservación aritmética independiente de ADA y NFT y el pago bruto. No se reserializa el script data hash.

El gate calcula min-ADA y tamaños a partir de los bytes reales, cota VKEY-only `unsigned+107`, fee mínimo, máximo consentido y márgenes explícitos de bytes, memoria y CPU. Rechazo estructural lanza error; incumplimientos cuantitativos devuelven `TECHNICAL_REJECTED` con códigos. Sólo una transacción sin incidencias se evalúa de nuevo con el CBOR exacto y UTxOs resueltos; exige cobertura exacta de propósitos e índices y consumo no superior al declarado. `TECHNICAL_PRE_ADMITTED` no autoriza envío; siempre signed/submitted/ledgerPhase1/deployable falsos. El resultado liga huellas de intención, CBOR, entorno y vector V3. No constituye atestación de observaciones ni de la autenticidad del evaluador. La API interna debe correlacionar el vector posicional y los parámetros con el contexto confiable; el runner compara REST/Mesh y los fingerprints C2R. El mismo auxiliar tarifario no cuenta como dos algoritmos independientes.

## Campaña

59 pruebas JavaScript de autoría con CBOR generado por encoder independiente, doble SHA-256 explícito y SDK/evaluador simulados. Ocho rutas positivas, mutaciones de recursos, datos y propósitos, duplicados semánticos, índice, firma, colateral, costo, reservas, evaluación y mutación durante await. Sin pruebas Aiken adicionales: fuentes y hashes inalterados.

Runner `dual-maintenance-admission-check.mjs`: usa fixtures sólo para observaciones sintéticas y comparación histórica; construye con D1 y exige la huella de intención y del CBOR unsigned registrada en el cierre D1. Auditoría canónica de las ocho rutas y evaluación final real local con Scalus, sin red adicional para admisión. Reserva cero sólo para contrastar evidencia histórica; demuestra rechazo al exceder margen de memoria por una unidad sin nueva evaluación. La reserva operacional queda pendiente. No se repiten publicaciones ni liquidaciones.

## Riesgos y límites

C2R continúa base experimental. Sin alta auténtica ni consentimiento inicial acreditado, observaciones reales, fase 1, registro real, firmas o envío. La auditoría posterior a firma H01 y la integración canónica de liquidación V2 quedan pendientes. El perfil es Preprod, un estado y pagador, testigos VKEY canónicos, uno o dos scripts V3. No se acepta otro propósito, múltiples patrocinadores o datums ajenos al perfil. Un incumplimiento de orden de inputs se rechaza en lugar de corregirse. Se conservan las reservas configurables, no se seleccionan valores de producto. No se reclasifica una referencia obsoleta como pérdida de derecho económico. No se aumenta el máximo autorizado, ni el suplemento, ni se reconstruye silenciosamente después del rechazo.

Fan-out: sin nuevas consultas de red en auditoría; una evaluación final si cumple controles. Costo SQL no aplica. Latencia por operación se mide por separado; p95/p99 no acreditados. Concurrencia: sin recursos mutables nuevos. Complejidad: parseo acotado del CBOR y comparaciones de conjuntos pequeños; no se escanea el ledger. Se vuelve a resolver el contexto de D1, no se vuelve a construir ni se llama Mesh.build dentro del gate. Las referencias reales requieren reobservación antes de envío.


## Resultado local

59/59 pruebas JavaScript aprobadas.

Ocho preadmisiones canonicas sinteticas aprobadas.
TECHNICAL_PRE_ADMITTED, sin issues, LOCAL_SUCCESS.
Ocho huellas unsigned completas de D1 reproducidas.
Identidades de scripts y blueprint preservadas.
Trece presupuestos de redeemers contrastados.

Ocho rechazos EX_MEM_RESERVE antes de nueva evaluacion.
Una sola evaluacion final por escenario.
Sin nuevas consultas externas.

Comisiones contrastadas mediante calculo racional independiente.
Colateral, retorno y conservacion contrastados.
Min-ADA comprobado contra los valores reportados por el auditor.

Margenes de comision: 31 lovelace en las tres rutas
independientes y 106 en las cinco delegadas.

Planificacion: 9.02 a 19.97 ms.
Construccion: 465 a 672 ms.
Admision: 46.34 a 116.60 ms.
Sin acreditacion de percentiles p95/p99.

Las reservas cero se utilizan exclusivamente para
reproducir evidencia historica.
No constituyen reservas operativas seleccionadas.

El auditor reutiliza la derivacion canonica de D1.
No representa una segunda implementacion independiente
del modelo economico completo.

Pendientes: liquidacion canonica V2, auditoria posterior
a firma, autenticidad de observaciones, alta autentica,
consentimiento inicial, retiro terminal y cierre.

Sin firma, envio, fase 1, despliegue ni promocion.

Evidencia: ../allocation/runs/GF-FIX-004D2-local-summary.json.
