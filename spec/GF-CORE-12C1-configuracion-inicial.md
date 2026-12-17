# GF-CORE-12C1 — Configuración económica inicial en la aplicación

Estado: APPLICATION_TERMS_CANDIDATE. Base `12388230c578900c2a6a5bcd9680ba1a5c98cce0`.
CORE-12C.1 continúa abierto. Sin aceptación productiva.

## Alcance

Se reutilizan WorkspaceShell, DraftSteps, DraftFields y el cliente financiero v2. La nueva acción Configurar condiciones se habilita en proyectos abiertos sin términos, con cabeza cero, facultades propias Configure visibles y consulta de recibos propios. El servidor decide siempre la autorización efectiva y el estado admisible. El borrador permanece en memoria del navegador. Su confirmación registra un solo comando configureTerms por executeOperational; no envía escrituras por fila. No convierte escenarios hipotéticos ni crea credenciales, consentimientos, acreditaciones ni compromisos.

El contrato inicial 015 se conserva: conversión p/q, necesidades y roles económicos, valoración/autorización con evidencias y vencimientos independientes, acuerdos adicionales, categorías, relaciones, bases, fórmulas fijas/porcentuales/con tope, obligaciones y máximos, mandatos de revisión, autoridades de cierre y grupos conjuntos disjuntos. El acuerdo inicial es de sólo lectura. Los identificadores económicos no son permisos institucionales. El formulario permite elegir facultades propias y exige al menos una autoridad de cierre explícita; no sustituye la administración institucional de organizaciones. Para las versiones iniciales usa el instante de apertura observado; las reglas pueden declarar otro inicio. No cambia ventanas del protocolo ni exige esas preferencias a otros clientes. No genera pruebas externas; se declaran referencias de evidencia. La validación semántica final corresponde al servidor.

Los importes son cadenas decimales canónicas y BigInt para las comprobaciones exactas. Q y p/q no se redondean. Las ventanas se ingresan en hora local y se transmiten como milisegundos enteros. Los importes se muestran en cuantos o unidades del activo, no se agregan magnitudes incompatibles. La presentación aún requiere refinamiento de identidades y unidades.

## Recuperación y rechazo

La misma reserva IndexedDB por principal/espacio contiene bytes canónicos y UUID para openProject o configureTerms. Se valida tamaño antes de reservar (8 KiB apertura; 8 MiB envelope de configuración, límite de interfaz explícito). Las restricciones de codec, SQL y HTTP siguen aplicándose. Se conserva la comprobación por hash y el recibo específico de cada acción. Se reconcilia con el comando exacto sin replay. NotObserved y Conflict no autorizan reenvío. No se persisten borradores no enviados ni tokens.

Defecto de integración identificado: el rechazo de términos por SQL se presentaba como 500 genérico y retenía la reserva incluso si el procedimiento había sido rechazado antes de COMMIT. Para executeOperational/configureTerms exclusivamente, el puerto clasifica una lista cerrada de errores de validación P0001 conocidos y SQLSTATE de integridad/rango. Se transforma en FinancialConfigurationRejected, antes del COMMIT y dentro del trabajo transaccional. HTTP devuelve 422 configuration_rejected sin detalles SQL. No se clasifica operational_identity_used, errores de transporte/protocolo ni CommitOutcomeUnknown. La reserva de esa solicitud se libera al recibir ese rechazo explícito; ninguna repetición automática. Se conserva descarte de conexión. No se modifica SQL, locking, RLS, AE, GM ni SP.

## Verificaciones

Autoría Node 22.16.0: 81/81 pruebas dirigidas en once archivos; TypeScript de módulos y sintaxis de Python/Node correctos. Vue SFC/build y PostgreSQL real pendientes de WSL. Prueba --terms sobre laboratorio aislado: apertura necesaria para fixture, rechazo por evidencia repetida después de iniciar configuración (422, rollback exacto), dos acuerdos, dos necesidades, reglas, representación y grupo conjunto, pérdida de respuesta HTTP después de confirmación real, reconciliación exacta sin reenvío, revocación y saldo cero. No repite catálogo 50+2. CI conserva campaña anterior y añade modo --terms. Demo añade CONFIG-ENSAYO abierto sin términos, con A/F, Q=10 y unidad ARS-centavo; sin capital.

Fan-out nominal: una operación de configuración (siete invocaciones SQL), una lectura posterior (siete), más comprobaciones de sesión normales; ningún N+1 de red. Validaciones por mapas/conjuntos de referencias, tamaño y cardinalidades acotadas; el costo interno SQL ya existe, no se acredita latencia nueva. Concurrencia: mismo lock, admisión, reserva y recibos. No se agregan tablas, índices, roles, pools ni workers. Capacidad productiva y pruebas sostenidas pendientes de CORE-13.

## Pendiente

Acreditar esta integración y continuar la misma etapa 12C.1: administración institucional y selección de perfiles, acreditación de ingresos y aplicación de compromisos con facultades independientes y recuperación económica. Las revisiones posteriores, planificación, autorizaciones, ejecución y cierre corresponden al recorrido posterior. No confundir configuración inicial con alta arbitraria de nuevas necesidades después de constituir los términos. Se mantienen todas las variantes y evidencias previas. No abrir otro bloque de optimización ni rediseñar el frontend.
