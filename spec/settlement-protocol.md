# GrantFlow — Especificación del protocolo de liquidación

**Versión:** 0.1 · **Fecha:** 10 de diciembre de 2026 · **Estado:** borrador para revisión.

## 1. Propósito y límites

El Settlement Protocol (SP) define las transiciones financieras válidas de capital bajo custodia, con independencia del mecanismo de persistencia, ejecución o liquidación. No calcula asignaciones óptimas ni determina las políticas institucionales. El Allocation Engine (AE) propone distribuciones; el Governance Model (GM) define reglas, elegibilidad y autoridades. La aplicación coordina las tres partes mediante contratos explícitos. Ningún componente requiere importar las implementaciones de los otros dos.

Se admite tanto una asignación manual como una calculada. Una propuesta no reserva ni transfiere fondos. El presupuesto aprobado no equivale al capital efectivamente depositado. La autorización institucional no sustituye la comprobación de las precondiciones financieras vigentes.

Esta especificación desarrolla las secciones 4, 6 y 7 del documento fundacional v0.1. No selecciona una representación en Cardano.

## 2. Alcance de la primera versión

- Un proyecto por instancia lógica, con múltiples compromisos y necesidades, sin límites de cardinalidad arbitrarios en el modelo.
- Un activo de financiación por proyecto; importes enteros en su unidad mínima.
- Financiación parcial y conjunta. Un lote de liquidación se aplica íntegramente o no modifica el estado financiero.
- Cierre autorizado que impide nuevos desembolsos y habilita la devolución de remanentes; devolución individual e independiente por compromiso.
- Comisiones, depósitos técnicos y gastos de infraestructura separados del principal financiero. No se especifica todavía quién los paga.
- Sin reservas de fondos, modificaciones de necesidades aprobadas, devoluciones de pagos ya efectuados, disputas, expiraciones automáticas ni múltiples activos en esta versión. Estas exclusiones no implican prohibiciones permanentes.

## 3. Entidades y estado

| Concepto | Identidad y datos mínimos |
|---|---|
| Proyecto (`Project`) | Identificador, activo, estado: `Open`, `Closing`, `Closed`. |
| Compromiso (`FundingCommitment`) | Identificador, proyecto, titular del derecho de devolución, referencia al acuerdo vigente, capital ingresado C, desembolsado D, devuelto R, custodiado S. |
| Necesidad (`FundingNeed`) | Identificador, proyecto, importe aprobado L, destinatario, referencia a aprobación y condiciones pertinentes, importe liquidado P. |
| Asignación (`AllocationLine`) | Identificador de compromiso, identificador de necesidad e importe positivo. |
| Orden de liquidación (`SettlementOrder`) | Identificador único, proyecto, activo, conjunto canónico de asignaciones, destinatarios vinculados y evidencia de autorización. |
| Evidencia de autorización (`AuthorizationEvidence`) | Evidencia verificable de la aprobación del contenido exacto de la orden según reglas autenticadas; su mecanismo concreto queda pendiente. |

Los identificadores deben ser inequívocos dentro de su ámbito. Dos compromisos del mismo financiador pueden tener políticas diferentes; por eso el saldo se controla por compromiso, no solamente por institución. Una necesidad registrada y aprobada no equivale a un gasto efectivamente ejecutado.

## 4. Invariantes

| ID | Propiedad |
|---|---|
| SP-I01 | Todos los importes de estado son enteros no negativos; cada movimiento tiene importe estrictamente positivo. |
| SP-I02 | Para cada compromiso i: C_i = D_i + R_i + S_i. Los incrementos de C corresponden a ingresos efectivos, no a promesas. |
| SP-I03 | Para cada necesidad j: 0 ≤ P_j ≤ L_j. |
| SP-I04 | Todo desembolso corresponde a una asignación elegible y autorizada bajo el acuerdo aplicable. |
| SP-I05 | La autorización vincula proyecto, activo, identidad de orden, compromisos, necesidades, importes y destinatarios, y el contexto de reglas necesario para verificarla. |
| SP-I06 | Una orden efectuada no puede producir un segundo desembolso por reenvío. La identidad y el contenido autorizado deben estar vinculados. |
| SP-I07 | Una devolución solamente puede beneficiar al titular legítimo del compromiso del que procede el remanente. |
| SP-I08 | Una transición financiera rechazada no altera el estado financiero; un lote aceptado registra y ejecuta todos sus movimientos como una unidad lógica. |
| SP-I09 | No se aceptan nuevos compromisos, nuevas necesidades ni liquidaciones en `Closing` o `Closed`. En `Closed`, todos los saldos custodiados son cero. |
| SP-I10 | Se conserva la pertenencia al proyecto y al activo de todos los movimientos. |

La conservación del principal no incluye comisiones ni depósitos técnicos. No se permite consumir principal para cubrirlos de manera implícita. No se presume que la detección de duplicados internos identifique facturas repetidas fuera del registro o bajo otra identidad.

## 5. Operaciones y transiciones

| Operación | Precondiciones esenciales | Efecto |
|---|---|---|
| `openProject` | Identidad nueva y apertura autorizada. | Crea un proyecto `Open`. |
| `commitFunds` | Proyecto abierto, compromiso nuevo, acuerdo válido, ingreso efectivo positivo. | C = S = importe; D = R = 0. |
| `registerNeed` | Proyecto abierto, identidad nueva, aprobación válida, importe positivo y destinatario definido. | L = importe; P = 0. |
| `settle` | Proyecto abierto, orden nueva y autorizada, líneas válidas, elegibles, saldos y topes suficientes. | Reduce saldos y aumenta desembolsos y cobertura; ejecuta pagos correspondientes y registra identidad de orden. |
| `beginClosing` | Proyecto abierto, cierre autorizado. | Cambia a `Closing`; no libera fondos por sí solo. |
| `refund` | Proyecto en cierre, compromiso con saldo positivo, devolución permitida al titular legítimo. | Devuelve todo S del compromiso; R aumenta en S y S pasa a cero. |
| `finishClosing` | Proyecto en cierre, todos los saldos custodiados iguales a cero. | Cambia a `Closed`. No requiere una autorización adicional arbitraria. |

No hay operación de reserva. La obtención de autorizaciones no muta por sí sola el estado de custodia. La lógica de apertura, aprobación y cierre debe autenticarse bajo las reglas institucionales, cuya definición es responsabilidad del GM. Se deberá comprobar que el mecanismo de implementación no permita bloquear indefinidamente una devolución legítima después de iniciar el cierre.

## 6. Regla de liquidación

Para una orden que contiene importes a_ij entre compromisos i y necesidades j:

- Cada línea tiene a_ij > 0. Para la versión inicial se exige una sola línea por par; el orden de presentación no altera su identidad canónica.
- Para cada compromiso i, la suma saliente q_i = Σ_j a_ij debe ser ≤ S_i.
- Para cada necesidad j, la suma entrante p_j = Σ_i a_ij debe ser ≤ L_j − P_j.
- Cada línea debe satisfacer las condiciones de elegibilidad y autorización aplicables.

Si todas las condiciones son verdaderas, y se efectúan las transferencias exactas a los destinatarios vinculados:

- S'_i = S_i − q_i; D'_i = D_i + q_i.
- P'_j = P_j + p_j.
- La identidad de la orden queda registrada como efectuada.
- C, R y L no cambian.

La comprobación de capacidad es acumulada por compromiso y por necesidad, no independiente por línea. Si alguna condición falla, el lote no se efectúa. No se requiere que la orden sea óptima. Dos órdenes concurrentes no pueden validar contra un estado obsoleto y producir conjuntamente un exceso: el mecanismo de ejecución debe revalidar o garantizar una transición equivalente y atómica.

La intención autorizada puede seguir siendo admisible aunque otras operaciones hayan modificado saldos; no se exige invalidación global por cualquier cambio. Debe revalidarse el estado relevante y la vigencia de sus autorizaciones.

## 7. Escenario de referencia

A compromete 100 unidades (equipamiento o software); B compromete 80 (solo equipamiento). Se aprueban equipamiento por 120 y software por 50.

1. Liquidación parcial: A aporta 40 y B aporta 50 a equipamiento. S_A = 60, S_B = 30, P_equipamiento = 90.
2. Una orden de B por 31 para equipamiento se rechaza: excede tanto su saldo como el importe pendiente.
3. Una orden de B por 1 para software se rechaza: destino no elegible.
4. B aporta sus 30 restantes a equipamiento. P_equipamiento = 120.
5. A aporta 50 a software. P_software = 50, S_A = 10, S_B = 0.
6. Se inicia el cierre y se devuelven 10 a A. A: 100 = 90 + 10 + 0. B: 80 = 80 + 0 + 0. Se completa el cierre.

La secuencia es ilustrativa; no impone una estrategia al AE ni un orden obligatorio de liquidaciones.

## 8. Pruebas de aceptación iniciales

| ID | Caso | Resultado |
|---|---|---|
| SP-T01 | Compromiso con ingreso efectivo positivo | Aceptar |
| SP-T02 | Importe de movimiento cero o negativo | Rechazar |
| SP-T03 | Liquidación parcial con dos financiadores | Aceptar; comprobar todos los saldos y destinatarios |
| SP-T04 | Dos líneas del mismo compromiso que individualmente caben, pero juntas exceden su saldo | Rechazar lote completo |
| SP-T05 | Dos compromisos que individualmente caben, pero juntos exceden el pendiente de la necesidad | Rechazar lote completo |
| SP-T06 | Asignación no elegible o autorización ausente | Rechazar |
| SP-T07 | Modificar importe, destinatario o identidad de una orden autorizada | Rechazar |
| SP-T08 | Reejecutar una orden efectuada | No efectuar un segundo pago |
| SP-T09 | Dos órdenes válidas por separado sobre la misma capacidad, incompatibles en conjunto | Solo efectos conjuntamente admisibles |
| SP-T10 | Devolución a un tercero o con proyecto abierto | Rechazar |
| SP-T11 | Liquidación después de comenzar el cierre | Rechazar |
| SP-T12 | Finalizar cierre con remanente | Rechazar |
| SP-T13 | Completar cierre tras devolver remanentes legítimos | Aceptar |
| SP-T14 | Asignación manual válida, no óptima | Aceptar |
| SP-T15 | Orden que cruza proyectos o activos | Rechazar |
| SP-T16 | Fallo de ejecución de una transferencia en un lote | No registrar el lote como efectuado ni producir efectos financieros parciales |

## 9. Decisiones pendientes y validación

La forma de representar la evidencia de autorización y su vigencia, las autoridades concretas, la elegibilidad, la política de comisiones, el camino de recuperación ante disputas y la semántica de confirmación de una transferencia aún deben especificarse. Una implementación centralizada con transferencias externas no adquiere atomicidad por usar una transacción SQL: tendrá que demostrar cómo satisface el contrato de liquidación o declarar una diferencia de alcance.

No se eligió número de UTxOs, esquema de persistencia, tokens, estrategias de locking ni mecanismos criptográficos. Se evaluarán por fan-out, costo de acceso a datos (SQL cuando corresponda), latencia p95/p99, concurrencia, complejidad y, en Cardano, presupuesto de ejecución y tamaño de transacción. Esta versión no es una auditoría ni un modelo probado; las pruebas de aceptación son propuestas.
