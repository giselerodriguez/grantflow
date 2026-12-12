# GrantFlow — Especificación del protocolo de liquidación

**Versión:** 0.2 · **Fecha:** 10 de diciembre de 2026 · **Estado:** borrador para revisión; extensiones conceptuales no implementadas.

> Evolución acordada: [GF-ECON-001](GF-ECON-001.md) define los requisitos objetivo del perfil cooperativo adaptativo. Este documento conserva su versión de línea base hasta la corrección correspondiente. No implica que las capacidades nuevas estén implementadas.

## 1. Propósito y límites

El Settlement Protocol (SP) define las transiciones financieras válidas de capital bajo custodia, con independencia del mecanismo de persistencia, ejecución o liquidación. No calcula asignaciones óptimas ni determina las políticas institucionales. El Allocation Engine (AE) propone distribuciones; el Governance Model (GM) define reglas, elegibilidad y autoridades. La aplicación coordina las tres partes mediante contratos explícitos. Ningún componente requiere importar las implementaciones de los otros dos.

Se admite tanto una asignación manual como una calculada. Una propuesta no reserva ni transfiere fondos. El presupuesto aprobado no equivale al capital efectivamente depositado. La autorización institucional no sustituye la comprobación de las precondiciones financieras vigentes.

Esta especificación define el contrato financiero abstracto. No selecciona una representación en Cardano.

## 2. Alcance de la primera versión

- Un proyecto por instancia lógica, con múltiples compromisos y necesidades, sin límites de cardinalidad arbitrarios en el modelo.
- Un activo de financiación por proyecto; importes enteros en su unidad mínima.
- Financiación parcial y conjunta. Un lote de liquidación se aplica íntegramente o no modifica el estado financiero.
- Cierre autorizado que impide nuevos desembolsos y habilita la devolución de remanentes; devolución individual e independiente por compromiso.
- Comisiones, depósitos técnicos y gastos de infraestructura separados del principal financiero. No se especifica todavía quién los paga.
- Sin reservas de fondos, modificaciones de necesidades aprobadas, devoluciones de pagos ya efectuados, disputas, expiraciones automáticas ni múltiples activos en esta versión. Tampoco admite reglas de paquete, ventanas económicas ni liquidaciones condicionadas a ingresos futuros. Estas exclusiones no implican prohibiciones permanentes. Las solicitudes que dependan de condiciones obligatorias no soportadas se rechazan explícitamente.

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

## 8.1. Extensiones financieras y garantías de ejecución

**Estado: propuesta de evolución, fuera del MVP.** Se conservan las siete operaciones iniciales y SP-I01–SP-I10. Las extensiones requieren diseño de transiciones, autenticación, pruebas y presupuesto de ejecución propios; no se habilitan por el solo hecho de estar descritas.

### Paquetes de financiación y atomicidad

Distinguir (1) cálculo de cobertura íntegra, (2) capacidad efectivamente asegurada, (3) orden autorizada, (4) pago ejecutado y (5) resultado funcional acreditado. Una condición de paquete puede exigir cualquiera de estos hechos, con semántica y evidencia definidas por el acuerdo. El SP verifica lo exigible antes de ejecutar; no decide la utilidad de hardware sin software ni acredita entrega física sin evidencia autenticada.

Si se exige pago conjunto atómico, el lote debe contener todos los pagos y satisfacer las condiciones globales, o no producir efectos parciales. Si se admiten pagos secuenciales con garantía de financiación del paquete, una propuesta óptima y varias firmas no bastan: se necesitará un mecanismo de reserva u otra garantía verificable. No se presume que una plataforma de pagos externa pueda garantizar atomicidad de varios destinatarios; su adaptador deberá demostrarla o declarar explícitamente el alcance distinto.

### Disponibilidad, reservas y conservación

La identidad C_i=D_i+R_i+S_i permanece inalterada. Un aporte previsto no incrementa C_i ni S_i. Una entrada efectivamente recibida puede constituir un compromiso nuevo según el perfil inicial; aumentar un compromiso existente exige una transición adicional autorizada en una extensión.

Si se admiten reservas, una descomposición candidata es S_i=F_i+Q_i, donde F_i representa principal libre y Q_i principal reservado; ambos no negativos. Una reserva mueve importe de F_i a Q_i sin modificar C_i,D_i,R_i,S_i. Debe vincularse a un propósito identificable y conservar el titular legítimo. Una liquidación consume capacidad libre o la reserva específicamente habilitada; no puede utilizar la misma capacidad dos veces. La liberación de una reserva retorna importe a F_i y no es devolución de capital. La devolución real reduce S_i y aumenta R_i. Si hay capital custodiado con otras restricciones temporales, F_i no equivale automáticamente a capacidad ejecutable: deben verificarse esas condiciones adicionales.

Para habilitar reservas es imprescindible definir caducidad, cancelación, consumo parcial, compatibilidad con cierre y recuperación. No se permite que una reserva huérfana o una autoridad no facultada desvíen remanentes. No se introduce una reserva real en v1; una orden autorizada no bloquea saldo.

### Revisión de necesidades y estado vigente

En una extensión, la necesidad conserva su identidad j y contador acumulado P_j. Un cambio de importe L_j a L'_j exige evidencia de revisión autorizada y condición L'_j≥P_j para mantener SP-I03. Ejemplo: L=100, P=60, L'=150 implica pendiente90. Una revisión a 50 con P=60 no puede aceptarse mediante esta transición. Requiere reglas explícitas de ajuste o recuperación que no se han diseñado. No se vuelve a registrar la misma necesidad con saldo histórico cero.

Una revisión de destino, importe u otra condición relevante no puede reutilizar consentimiento cuyo contenido ya no corresponda. La ejecución revalida las versiones y condiciones pertinentes de cada orden, sin invalidar necesariamente órdenes ajenas por una revisión local. No se borra el historial de liquidaciones.

### Tiempo y hechos externos

Si el acuerdo exige ventanas de pago o disponibilidad, la ejecución comprueba la referencia temporal y los hechos autenticados pertinentes. Un precio proyectado o vencido no es un nuevo límite aprobado. El SP no convierte una promesa en custodia ni una proyección en autorización. El mecanismo de evidencia de precio, entrega y tiempo depende de la implementación; no se introduce un oráculo universal ni se presume confianza automática en un operador.

### Pruebas adicionales propuestas

| ID | Caso | Resultado esperado en una extensión compatible |
|---|---|---|
| SP-T17 | Orden conjunta incompleta bajo regla de paquete atómico | Rechazar sin efectos financieros |
| SP-T18 | Aporte proyectado para día90, intento de pago al día30 sin saldo | Rechazar; no contabilizar promesa como custodia |
| SP-T19 | Reserva de 30 sobre S=70 | S sigue en70; libre40, reservado30, sin desembolso |
| SP-T20 | Dos órdenes pretenden usar la misma reserva | Solo efectos conjuntamente admisibles |
| SP-T21 | L100, P60, revisión autorizada L150 | Pendiente90; preservar historial |
| SP-T22 | L100, P60, intento de revisión ordinaria L50 | Rechazar; requiere ajuste separado |
| SP-T23 | Pago con autorización vinculada a condiciones modificadas | Rechazar evidencia obsoleta cuando cambie el contenido autorizado |
| SP-T24 | Cierre con reserva vigente | Aplicar condiciones de cierre/liberación definidas; no devolver capital ajeno |
| SP-T25 | Solicitud con regla de paquete, reserva o revisión no soportada | Rechazar explícitamente en el perfil inicial |

Estas pruebas son requisitos futuros, no resultados de ejecución. No se añaden operaciones ni invariantes numeradas definitivas hasta formalizar sus transiciones. Las invariantes existentes siguen siendo obligatorias.

### Impacto operativo a medir

Las dependencias pueden ampliar el conjunto de estados que deben verificarse en una operación; las reservas pueden inmovilizar capital y añadir contención; las versiones pueden aumentar el historial y costo de recuperación de hechos. Deben medirse fan-out, SQL (si corresponde), latencia p95/p99, locks o conflictos de estados, reintentos, complejidad y presupuesto de validación. No serializar todo el proyecto por defecto ni materializar todo su historial en cada liquidación. La evidencia de cumplimiento no equivale a demostrar optimalidad del plan.

## 9. Decisiones pendientes y validación

La forma de representar la evidencia de autorización y su vigencia, las autoridades concretas, la elegibilidad, la política de comisiones, el camino de recuperación ante disputas y la semántica de confirmación de una transferencia aún deben especificarse. Una implementación centralizada con transferencias externas no adquiere atomicidad por usar una transacción SQL: tendrá que demostrar cómo satisface el contrato de liquidación o declarar una diferencia de alcance.

No se eligió número de UTxOs, esquema de persistencia, tokens, estrategias de locking ni mecanismos criptográficos. La incorporación de reservas, revisión y condiciones temporales está supeditada a una especificación verificable de sus transiciones y derechos. No modifica el perfil inicial. Se evaluarán por fan-out, costo de acceso a datos (SQL cuando corresponda), latencia p95/p99, concurrencia, complejidad y, en Cardano, presupuesto de ejecución y tamaño de transacción. Esta versión no es una auditoría ni un modelo probado; las pruebas de aceptación son propuestas.
