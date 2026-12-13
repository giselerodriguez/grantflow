# GF-FIX-004C2R — Composición física de SP: mantenimiento técnico

**Estado:** DELEGATED_MAINTENANCE_SYNTHETIC_VALIDATED. No desplegar.

## Motivación y contrato de alcance

C2 queda como evidencia del bloqueo: Core 16199 bytes ledger, rechazo SDK 16442 > 16384. Once operaciones sintéticas válidas no acreditan publicabilidad. No se modifica ningún archivo histórico. Se requiere cierre C2 con `STATE_MAINTENANCE_SYNTHETIC_VALIDATED_PUBLICATION_BLOCKED`.

Se extrae exclusivamente StateTopup (constructor 5: raíz, acuerdo, necesidad, centinela, recibo). Se conservan constructores 0–4, datums V2, C1 refund y top-ups de compromiso, y Settlement B2R. No se incorporan altas, revisiones, retiro terminal, cambio de titular, cierre ni otros handlers FIX-005. No se selecciona todavía un perfil de producto.

## Dependencias y seguridad

Maintenance y Settlement no tienen parámetros de proyecto; se compilan primero. Core se aplica con seed, agreement_hash y ambos hashes. No hay ciclo: Maintenance deriva política y datum de la entrada Spend, lee el redeemer Spend real y verifica la delegación. El hash de Core no es un parámetro de Maintenance. El ledger debe ejecutar ambos propósitos. Core fija la credencial específica, exige dirección enterprise del script y datum inline exacto; `MaintenanceForward { policy,target,agreement_hash }` se construye a partir de su contexto, no de un dato aportado por el usuario. El redeemer Spend real debe coincidir y el retiro cero debe tener el redeemer exacto. Dos redeemers y un único retiro cero, sin sustitución por Settlement. Maintenance repite el enlace y aplica el predicado C2 sin cambiarlo: sólo proyecta redeemers y withdrawals tras acreditar su forma íntegra, dejando todos los demás campos del Transaction intactos. C2 valida aislamiento, ausencia de mint/cert/votes/proposals/treasury, raíz, estado, tipo, titular, sucesor, aportante, firma requerida, fondeo y cambio. La procedencia del alta permanece pendiente. Un retiro aislado no sustituye un Spend legítimo. No se afirma autenticidad de un proyecto arbitrario que voluntariamente use otra política.

Refund y SponsoredRefund se validan directamente en Core por la ruta C1 sin Withdraw. Top-up de compromiso también. Liquidación requiere Settlement, no Maintenance. La presencia de ambos retiros no permite ejecutar StateTopup. No se modifica el especialista B2R. El laboratorio acredita las referencias y los propósitos exactos; no firma, no envía, no ejecuta fase 1.

## Campaña de aceptación

- 18 pruebas JS con doble de Mesh: cinco composiciones, diez mutaciones del auditor, tres del costo. No son pruebas criptográficas.
- 44 casos Aiken de mantenimiento delegado (32 heredados y 12 de enlace); 33 casos Aiken de recuperación (32 C1 y uno cruzado). Ejecutar módulos por separado, cero warnings.
- Compilar sin sustituir blueprint histórico. Medir identidad C5E/B1/B2/B2R/C1/C2, tres scripts candidatos y referencias por ruta.
- Publicación sintética de Core, Settlement y Maintenance (una transacción por script); registro sintético por referencia de Settlement y Maintenance. Core sólo mint/spend: no tiene handler publish/withdraw, no se registra como credencial de retiro. Los registros no autorizan inmovilizar fondos reales. El laboratorio evalúa certificado en CBOR final y verifica el único presupuesto Cert, sin ampliar el gate de liquidación. La ruta de desregistro sigue pendiente de acuerdo; no se implementa contador global.
- Ocho mantenimientos, tres liquidaciones, evaluación CBOR final; el recibo usa holder sustituto. Mantener exactamente identidad y valores económicos de cada fixture (cambia política del nuevo Core). Comprobar ausencia de referencia a Maintenance en refund/liquidación, y ausencia de Settlement en mantenimiento delegado. No declarar nueva frontera de saturación ni p95/p99.
- Comparar tamaño ledger y publicación, memoria, CPU, fees, capital y comisiones de preparación. La suma de los tres scripts es infraestructura, no el costo de referencia de una transacción. Se cobra por scripts efectivamente usados. La comparación C2 es contrafactual porque no es publicable. C1 permite comparar las seis operaciones comunes, no las cinco nuevas. Capital C2 hipotético sólo bajo misma geometría de output; no representa depósito acreditado. Reportar capital recuperable por separado de comisiones y depósitos de registro sin devolución garantizada. El cociente capital adicional/ahorro unitario es equivalencia de flujo nominal, no amortización económica; para una mezcla de operaciones usar suma de cantidades por ahorro y descontar costo de oportunidad y comisiones iniciales. No asumir volumen, tasa ni precio ADA.

## Costos y concurrencia

Una referencia y un propósito adicional sólo en top-ups de los cinco estados. No se introduce ningún UTxO compartido de control global. Raíz consumida en top-up de raíz; referencias obsoletas y contención inducida siguen pendientes FIX-007. La disponibilidad del especialista de mantenimiento condiciona esa ruta, no refund. El mayor capital técnico puede ser compartido sólo para código de especialistas de igual identidad; Core aplicado depende del proyecto. No se promete reducción de costo de todas las rutas ni se aprueba registro permanente. Medir antes de seleccionar arquitectura. Mantener H01: revisión posterior a firma y parámetros/min-ADA/fee, sin modificación del cuerpo autorizado.

## Limitaciones de autoría

Aiken y Mesh/Scalus reales no disponibles en el entorno de autoría. Se han ejecutado únicamente las pruebas JavaScript de representación/auditor con dobles y comprobación sintáctica JS. No hay promesa de tamaño compilado o ejecución exitosa. En particular, la evaluación del propósito Cert con Mesh debe acreditarse localmente. Los dos módulos Aiken nuevos reutilizan los fixtures acreditados, no son ejecuciones ya acreditadas.


## Resultado local

95 pruebas aceptadas: 18 JavaScript y 77 Aiken.
Compilacion sin errores ni warnings.

Tres publicaciones sinteticas y dos registros por referencia
aprobados. Ocho mantenimientos y tres liquidaciones aprobados.
Bloqueo sintetico de publicacion C2 resuelto.

| Script | Bytes ledger | Cota publicacion | Margen |
|---|---:|---:|---:|
| Core | 14470 | 14737 | 1647 |
| Settlement | 15535 | 15802 | 582 |
| Maintenance | 9038 | 9305 | 7079 |

Core reducido en 1729 bytes respecto de C2.
Settlement conserva su identidad.
Refund y top-up compromiso sin especialistas.
Cinco top-ups delegados con Spend y Withdraw.
Sustitucion sintetica de referencia preservada.

Distributed-6: memoria 17068245, margen 431755.
Presupuestos Withdraw de liquidacion preservados.
Principal, reconocimiento y titularidad preservados.

Capital tecnico: 174990630 lovelace.
Capital adicional respecto de C1: 44694860 lovelace.
Comisiones iniciales: 2935742 lovelace.

Las seis operaciones comunes son mas costosas que C1.
Respecto del contrafactual C2, liquidaciones y refunds
ahorran comisiones, mientras los cinco top-ups delegados
se encarecen. No se afirma ahorro universal.

La reutilizacion de especialistas es potencial, no una
mutualizacion implementada. Los depositos de registro
no tienen recuperacion garantizada.

Se selecciona C2R como base experimental de FIX-004D,
sin promocion a producto ni custodia real.

## Precisiones de auditoria

C2R-H01: Core conserva 1647 bytes de margen.
C2R-H02: Distributed-6 conserva 431755 unidades de memoria.
C2R-H03: Maintenance es dependencia de cinco top-ups,
no de la recuperacion de principal.
C2R-H04: registro sintetico no equivale a registro real.
C2R-H05: modularizacion con compromisos de costo y capital.

Pendientes: alta autenticada, consentimiento inicial,
retiro terminal, cierre, admision de producto, control
posterior a firma, disponibilidad real y concurrencia.
No se acredita p95/p99 ni nueva frontera de saturacion.
Sin firma, envio, fase 1 ni despliegue.

Evidencia: ../allocation/runs/GF-FIX-004C2R-local-summary.json.
