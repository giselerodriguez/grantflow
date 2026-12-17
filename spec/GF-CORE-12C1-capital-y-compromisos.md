# GF-CORE-12C1 — Capital y compromisos en la aplicación

Fecha: 17/12/2026. Estado APPLICATION_CAPITAL_CANDIDATE. No aceptación productiva.
Base Git: 7a36bf48b9c8a41f6cfb9fc6ba875c635ea22f03.

## Integración

En Compromisos se ofrecen tres formularios: acreditar evidencia de ingreso, constituir compromiso y ampliar compromiso. Reutilizan DraftFields y la frontera financiera v2; no calculan asignaciones ni crean acreditaciones implícitas. La identidad de financiador procede del acuerdo; una ampliación conserva titular de devolución, vigencia e identidad del compromiso y utiliza las versiones observadas. Los importes son enteros exactos (BigInt para validar, wire decimal etiquetado), sin conversiones Number. Se genera requestId sólo al reservar el comando.

La acreditación exige Accredit sobre la fuente y no registra capital. La incorporación exige Write del financiador, una evidencia coincidente no consumida y un principal distinto del acreditador. El servidor decide la autorización efectiva. La interfaz sólo conoce Read/OwnReceipt y Configure por el catálogo vigente: no presenta los botones como prueba de las facultades Accredit/Write y no amplía el catálogo por inferencia. No se hace transferencia externa. No se modifica SQL 001–024, AE, GM, SP ni codec.

Recibo operativo de acreditación: executeOperational/reconcileOperational. Recibo económico de CommitFunds/ExpandFunds: applyIncome/reconcileMutation. El registro IndexedDB mantiene una reserva por principal/workspace, comando exacto y digest. Se valida la correspondencia del recibo con evidencia, scope, compromiso, importe y versiones antes de limpiar la reserva. NotObserved, Conflict, respuesta incompatible o resultado incierto no habilitan reenvío. Sólo se liberan rechazos inequívocos de HTTP y un conjunto cerrado de excepciones semánticas P0001 del puerto de capital, antes de COMMIT. Conflictos de identidad, restricciones no clasificadas y fallos de conexión permanecen conservadores. COMMIT incierto nunca se reclasifica.

## Usabilidad

- Equivalencia decimal positiva con coma o punto, convertida exactamente a p/q irreducible. Se conserva Q del proyecto; incompatibilidad se rechaza sin redondear. p/q siguen disponibles para relaciones no decimales finitas.
- Antes de avanzar en condiciones se inspeccionan los campos del paso y la compatibilidad de conversión; las demás validaciones semánticas cruzadas se mantienen en la revisión final y en el servidor.
- Etiqueta de unidad de activo distingue identidad de importe.
- Guardado explícito de borradores de apertura y condiciones en sessionStorage de la pestaña. No se guardan tokens, confirmaciones ni comandos ya enviados. Clave incluye principal y workspace; condiciones también proyecto y versión inicial temporal. La restauración se ofrece sólo tras autenticar y entrar al ámbito con la capacidad UI correspondiente; volver a revisar/confirmar es obligatorio. Límite 1 MiB por borrador, recuperación hasta una hora; se elimina al detectar vencimiento o por acción explícita. Esto no es cifrado ni borrado seguro temporizado; datos locales son accesibles a scripts del mismo origen. No usar equipos compartidos; la restauración de pestañas depende del navegador. Borradores no son garantía de recuperación ni sustituyen el recibo. No se guardan borradores de capital en esta entrega.

## Laboratorio y verificación

--capital prueba con dos principales OIDC y PostgreSQL descartable: rechazo sin Accredit, acreditación sin capital, prohibición de aplicar evidencia propia, dos compromisos, pérdida de respuesta después de confirmación de segundo ingreso, reconciliación exacta, ampliación, rechazo de reutilización de evidencia, revocación y conservación. Esperado head 3, capital/saldo 30000, desembolso/devolución/reconocimiento 0, C1 versión 2 capital 20000. No prueba caída física del servidor ni UX automática.

--demo prepara CONFIG-ENSAYO con condiciones válidas, dos acuerdos y necesidades de cobertura conjunta, C1=15000, C2=10000, evidencia DEMO-EXTRA=5000 para ampliar C1 del acuerdo A. Las acreditaciones las realiza gf-source separado de gf-ui; sólo el financiador de ensayo entra automáticamente desde navegador. Datos ficticios y comprobantes de ensayo, nunca usar fuera del laboratorio. No se requiere reconfigurar manualmente el proyecto. Reutilizar interfaz y no añadir dependencias.

## Criterios técnicos

Fan-out: camino nominal de 7 consultas SQL por mutación/reconciliación, una observación posterior (7) tras confirmación; no llamadas por fila. No nuevas tablas, índices, locks, pools ni workers. El registro de borrador no hace SQL. Admisión y locks preexistentes. No se afirma mejora de p95/p99 ni escalabilidad; medición sobre producto final pendiente CORE-13. Validaciones del formulario y borradores acotadas por el esquema y los límites; no duplican AE/GM. Para seleccionar fuente autorizada y distinguir facultades Write/Accredit falta directorio integrado. Administración institucional, selección unificada de perfiles y flujos de planificación/ejecución siguen pendientes.

## Acreditación

Autoría: 68 pruebas dirigidas Node 22.16.0; TypeScript estricto de módulos cambiados, sintaxis JS y Python. Sin PostgreSQL/Docker/pnpm disponibles; build Vue, prueba --capital y comprobación manual en WSL pendientes. Conservación de hashes históricos a verificar por checker WSL; no declarar cierre de CORE-12C.1.
