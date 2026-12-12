# GF-CLOSE-004 — Retiro terminal de un compromiso

Estado: implementación experimental; revisión estática realizada, compilación Aiken y CI pendientes. No desplegado.

## Contrato

Se implementa el retiro unitario de CLOSE-001 §3.3. No es una nueva operación financiera del SP abstracto. Se consume PROJECT Closing auténtico con N>0 y un COMMITMENT auténtico con S=0 y C=D+R+S. Cualquiera puede financiar la transacción; no se exige firma discrecional del opener ni del funder. Para proyectos nuevos del perfil acordado, el depósito técnico del compromiso pertenece al funder; no se presupone la titularidad de depósitos históricos.

- Spend de raíz: `RetireCommitment(commitment_ref, supplement)`.
- Spend de compromiso: `FollowRetirement(root_ref)`.
- Mint: `BurnCommitment(root_ref)`.

Los constructores se agregan al final de sus respectivas enumeraciones. No cambian los datums ni los constructores anteriores. El ancla global es la raíz: autentica los dos inputs, exige los tres propósitos y redeemers exactos, y la quema de exactamente −1 unidad del token del compromiso, sin ningún otro mint. Prohíbe otros inputs de script o portadores de activos de la política, retiros de recompensas, certificados, votos y propuestas. Las entradas de fondeo ordinario siguen permitidas. La única salida portadora de activos de la política es el sucesor auténtico de PROJECT, que conserva su dirección, valor, versión, acuerdo y depósito, y decrementa N exactamente una vez. El compromiso no tiene sucesor.

El pago usa `ClosurePayment` con dominio `GRANTFLOW/DEPOSIT/V1`, política, referencia física consumida, identidad de compromiso e importe exacto del depósito. Se reutiliza la validación de pago de CLOSE-003, que exige una única etiqueta tipada para política y referencia, destino completo de clave sin stake, ADA puro, sin script de referencia y suplemento explícito no negativo. Comisiones y suplemento se financian externamente. No se contabiliza el depósito como devolución de principal. El mint y el spend seguidor autentican la raíz consumida en Closing y comprueban que su redeemer de retiro identifica exactamente el compromiso; no aceptan delegación a un seguidor, a BeginClosing ni a otro propósito. La validación global de sucesor y pago se ejecuta en la raíz, no tres veces.

## Criterios y pruebas

38 pruebas nuevas (4 positivas y 34 negativas) en `project_retirement_test.ak`: composición de los tres handlers; compromiso previamente reembolsado o totalmente desembolsado; suplemento; salidas reordenadas; fase y contador incorrectos; principal pendiente; contabilidad; raíz y compromiso falsos; modificación de acuerdo y depósito; quema ausente, incorrecta o combinada; sucesor de compromiso; pago ausente, incorrecto, duplicado o de otro dominio; referencia en lugar de consumo; delegación incorrecta y mint ajeno. Los contextos sintéticos no sustituyen fase 1 ni la evaluación de una transacción real. Pendiente ejecutar `aiken check --deny -m 'project_retirement_test.{}'` y CI.

Arquitectura: módulo `retirement.ak` independiente, reutiliza autenticación de estado y validación de pago. Contratos: preserva SP-I02, I07–I10, según revisión estática; falta regresión y revisión integral de ramas. Seguridad: token y datum autenticados, enlace de propósitos, valor exacto, no composición implícita ni doble satisfacción. Fan-out: dos estados consumidos y un sucesor de protocolo, tres propósitos de script; no enumeración global. SQL: no aplica. Latencia/ExUnits: sin mediciones nuevas. Concurrencia: el retiro serializa la raíz y puede invalidar referencias de devoluciones concurrentes; no se introduce lock de aplicación. Complejidad: recorridos de inputs/outputs locales, contador constante en número de campos respecto de N; N retiros para N compromisos, sin lote todavía. No dependencias nuevas.

## Límites

Sin Aiken instalado en el entorno de preparación: no se afirma compilación ni PASS. No se regeneró el blueprint, no se desplegó y no se transmitieron transacciones. La capacidad de liberar depósitos de raíz, necesidades, registros y recibos no se incorpora. El cierre final N=0 se implementará en CLOSE-005. La inducción del contador debe revisarse sobre todas las ramas antes de declarar cerrado el ciclo. Los estados históricos quedan sujetos a su script original. El supuesto sobre titularidad exige acuerdo explícito del perfil nuevo antes del despliegue.
