# GF-FIX-004D1 — Constructor canónico de mantenimiento V2

**Estado:** CANONICAL_MAINTENANCE_CONSTRUCTION_SYNTHETIC_VALIDATED. No desplegar.

## Alcance y dependencia

Base experimental C2R, cierre declarado en la revisión del commit `2bd921d87b0f45568fd1d6d255c5d03a03e331f3`. Se exige el resumen C2R consolidado y blueprint exacto en el runner. Autoría sobre snapshot B2 más deltas B2R/C1/C2 (corrección de test)/C2R; no checkout de ese HEAD. Se añaden exclusivamente archivos nuevos; no se cambian validadores, ABI, modelo financiero, ni experimentos históricos. No se introduce cuarto script ni actualización dinámica. Inventario previo a FIX-005: `GF-FIX-005-inventory.md`.

El constructor C2R de laboratorio fabrica estados e identidades. La frontera canónica debe recibir estados normalizados del adaptador confiable (dirección Shelley completa en hex, ref, cantidades bigint, datum inline, referenceScript), configuración aplicada por el servicio, observaciones acotadas de holders, petición con importes explícitos y ventana. El cliente no suministra snapshots, configuraciones, scripts, funciones, pruebas de ejecución ni evidencia confiable. No se demuestra procedencia/actualidad mediante el mero hash.

## Contrato

`prepareMaintenanceIntent(observed, config, request, blake)` en `off-chain/coordination/dual-maintenance-intent.mjs`: perfil `dual-maintenance-intent/v1`, exclusivamente Preprod; un estado, un pagador, un input ADA puro, un colateral ADA puro. Deriva NFT por dominio/semilla/identidad usando el mismo hash Data de F4D1, valida dirección completa, valor exacto y ausencia de reference script en estado, raíz y auxiliares. Raíz Open/Closing, acuerdo y política exactos, contador positivo para compromiso; refund en Closing o intervalo íntegramente después del vencimiento del compromiso. No añade restricciones económicas a top-ups preautorizados. La raíz se consume sólo en el top-up de raíz. Las revisiones, altas, retiros, cierre no están habilitados. Comprueba referencias disjuntas. Para cada rol necesario selección de hasta 16 observaciones, identidad exacta de código observado y red; no necesita consultar Settlement ni Maintenance para refund/top-up compromiso. Configuración de los tres hashes fijada por instancia, no seleccionable por cliente.

El constructor reutiliza `commitmentMaintenance` y `stateTopup`, no duplica el cálculo económico. Determina destinatario, principal, titular, sucesores, redeemer y composición. Los suplementos y el fee máximo son explícitos, aportante identificado igual al pagador si patrocinado. No cambia importes para alcanzar mínimos ADA: rechazo y nueva propuesta. Fondos suficientes para suplementos y fee máximo, sin descontar principal. Payer es testigo necesario; sólo patrocinio exige además signer explícito. La intención vincula referencias físicas, red, ventana y fee máximo. La selección de otro holder cambia la intención pero no extingue derechos. No demuestra consentimiento firmado ni aceptación inicial de top-ups.

`prepareMaintenanceTransaction` comprueba vínculo de slots con ventana, hashes V3 y referencia exacta del holder resuelto, reconvierte DTOs a partes Mesh, comprueba min-ADA preliminar de outputs protegidos, no permite top-up automático de colateral, no llama provider ni construye/firmar/envía CBOR. La política de comisión máxima se debe comprobar sobre el CBOR construido, no sólo disponibilidad de fondos. El resultado es `MAINTENANCE_PLAN_PREPARED`, nunca dictamen de admisión. No hay imports desde experiments en módulos de coordinación nuevos.

## Aceptación

- 49 pruebas JS nuevas: ocho intenciones y ocho traducciones comparadas con fixtures C2R (dobles Mesh/hash explícitos), 33 restantes de validación/adversariales; 49 ejecutadas y aprobadas en autoría con Node v22.16.0. No representan evaluación Plutus.
- Runner `dual-maintenance-canonical-check.mjs` usa únicamente el constructor nuevo para construir la transacción. Fixture histórico sólo como fuente de observación sintética y oráculo de auditoría. Comparar partes, recursos, hash del cuerpo, hash de integridad, tamaño, fee, ExUnits declaradas, conservación, cambio y referencias con evidencia C2R. Auditar CBOR y evaluar CBOR final con Scalus; no confundir igualdad de hash de cuerpo con igualdad byte a byte de transacción completa. Se emite digest del CBOR nuevo. Mismo epoch/parámetros/fingerprints y cost model V3 posicional o rechazo de comparación. No reconstruir una segunda transacción para comparar; no firma, envío, fase 1 ni custodia. Usar blueprint generado por C2R; si no existe, recuperar compilación exacta sin reemplazar blueprint histórico.
- Ocho ejecuciones separadas: root, agreement, need, sentinel, receipt, refund, topup, refund-topup. No repetir publicaciones, registros ni liquidaciones porque este cambio no modifica sus rutas. No se declara PASS de ejecución hasta observar resultados.
- Cierre con commit pequeño y hashes de fuentes y logs. No promover a producto.

## Auditoría y siguientes pasos

Arquitectura: AE/GM independientes, SP no depende de fixtures en constructor. Fan-out de planificación: un target, a lo sumo una raíz, dos auxiliares ADA y hasta dos referencias de código; selección acotada (16 observaciones por rol). Lecturas reales del servicio y su frescura aún pendientes; laboratorio 2 REST + 1 Mesh chain. SQL no aplica a estos módulos puros. Latencia de planificación se mide separadamente de construcción/evaluación; sin p95/p99. Concurrencia: conserva contención de raíz, resto consume sólo estado objetivo; no hay nuevo registro global mutable. Complejidad lineal en observaciones acotadas y tamaño del datum; sin reconstrucción de historial.

FIX-004D no queda cerrado por D1. Pendiente: admisión canónica específica de mantenimiento (auditor no experimental, reservas explícitas, comisión máxima y colateral/retorno, identidad de recursos y evidencia), proyección/constructor ABI V2 de liquidación y gate sin dependencia de fixtures, observación/reobservación confiable, auditoría de CBOR firmado H01 y reconciliación. No generar veredicto de producto a partir de resultados sintéticos. Adaptador y gate pueden compartir auxiliar tarifario, no constituyen algoritmos independientes; limitar H02 al perfil observado. Los mínimos exactos y los márgenes 31/106/136 lovelace obligan a control de firma y parámetros.

C2R no constituye victoria económica universal: top-ups delegados se encarecen, ninguna operación común mejora respecto de C1, C2 es contrafactual. En refund patrocinado 0,5 ADA de principal requieren 2,759488 ADA de fondeo externo (1,267060 incremento, 0,982640 suplemento, 0,509788 comisión). No todo es gasto irreversible. Disponibilidad protocolar y viabilidad económica distintas. Medir retiro combinado sin imponer mínimo de principal ni deducir gastos de éste. Mantener 174,990630 ADA de capital sintético separado de 2,935742 ADA de fees de instalación y reconocer hipótesis de reutilización, no autorización de registro permanente.

La proyección del Transaction en Maintenance está limitada a la composición exacta de C2R. No reutilizarla para Mint, Cert, varios Spend ni nuevas transiciones sin demostrar nuevamente equivalencia. Core conserva 1647 B de margen, Settlement 582 B y Maintenance 7079 B; memoria Distributed-6 margen 431755. No declarar frontera de saturación final ni optimizar de nuevo sin evidencia.

Limitaciones de autoría: Node disponible, Aiken/Mesh reales no disponibles. Runner preparado y comprobado sintácticamente, no ejecutado con Mesh en autoría. La base de fuentes no contiene el último cierre Git local; el runner exige el resumen real. D1 no acredita consentimiento, inclusión, vigencia, fase 1, firma, custodia o seguridad formal.


## Resultado local

49/49 pruebas JavaScript aprobadas.

Ocho construcciones canonicas sinteticas aprobadas.
Igualdad de partes Mesh y hash del cuerpo respecto de C2R.
Evaluacion final del nuevo CBOR aprobada en los ocho casos.

Memoria, CPU, comision, principal, titularidad,
suplementos y cambio identicos a C2R.

Blueprint e identidades de los tres validadores preservados.
Sin modificaciones on-chain.

Tres operaciones independientes sin Withdraw.
Cinco operaciones delegadas con un Withdraw.
Sustitucion sintetica de referencia preservada.

Comisiones contrastadas mediante calculo racional independiente.
Margenes: 31 lovelace en operaciones independientes,
106 lovelace en operaciones delegadas.

Planificacion observada: 13.06 a 32.45 ms.
Construccion: 518 a 1034 ms.
Evaluacion final: 29 a 127 ms.
No constituyen percentiles ni benchmark estadistico.

Inventario previo de FIX-005 preparado.
No se modifica la distribucion fisica de validadores.

La igualdad del cuerpo no equivale a una comparacion
byte a byte de la transaccion historica completa.

Pendientes: admision canonica, integracion de liquidacion V2,
observaciones confiables, control posterior a firma,
alta autenticada, consentimiento inicial y retiro terminal.

Sin firma, envio, fase 1, despliegue ni promocion a producto.

Evidencia: ../allocation/runs/GF-FIX-004D1-local-summary.json.
