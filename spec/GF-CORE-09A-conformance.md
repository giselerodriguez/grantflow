# GF-CORE-09A — Contrato de ensayo y vector nominal común

Base: cierre 08F3 (`329da7d0e7e026f4e26976e3188ad79bbef7ffbb`). Requisitos normativos: GF-ARQ-001 RF-ARQ-001, GF-ECON-001 ECON-I01–I15, GF-ECON-002 §§2–7 y GF-CORE-01-acceptance. Este incremento no sustituye los contratos ni certifica todavía conformidad multientorno. No modifica los tres núcleos ni los adaptadores históricos; no ejecuta pagos.

## 1. Matriz obligatoria (objetivo, no acreditación)

Todas las columnas son obligaciones del producto final. La comparación económica se limita a perfiles compatibles; la modalidad y la evidencia física permanecen diferenciadas.

| Capacidad | Reference | SP-PostgreSQL financiero | SP-Cardano | Invariantes / evidencia pendiente |
|---|---|---|---|---|
| Identidades, roles y ámbitos | Hipótesis explícitas | Identidades y facultades autenticadas | Correspondencia identidad/credencial y autoridad on-chain | I01, I08; no inferir autoridad por ser beneficiario |
| Constitución y conservación de capital | Capital hipotético | Ingreso acreditado y asiento | Activos nativos bajo condiciones autenticadas | I02; C=D+R+S por compromiso |
| Elegibilidad y máximos acumulados | Obligatorio | Obligatorio | Obligatorio | I03–I04; acuerdo, categoría, relación, necesidad |
| Obligaciones y autorización distintas | Obligatorio objetivo | Obligatorio | Obligatorio | I05; reglas porcentuales y límites, sin convertir promesa en saldo |
| Contabilidad dual exacta | Obligatorio objetivo, no soportado hoy en SP nominal | Obligatorio | Obligatorio | I06; Q,p,q, reconocimiento histórico, representabilidad |
| Adaptación e históricos | Obligatorio | Obligatorio | Obligatorio | I07–I08; versiones, facultades, evidencia y ventanas independientes |
| AE/GM independientes y admisión SP | Obligatorio | Obligatorio | Obligatorio | I09–I11,I15; certificado, no optimalidad ni equidad implícitas |
| Liquidación y cobertura íntegra | Efecto hipotético | Efecto contable con evidencia suficiente; transferencia externa no implícita | Transferencia bajo reglas de ledger y confirmación | I11–I12; Atomic y Partitionable según contrato, no fraccionar FULL_REQUIRED |
| Replay, resultado incierto y recuperación | No duplicación dentro de rama | Efecto y acuse transaccionales; conciliación | Identidad consumida, confirmación y reconciliación | I12–I13; concurrencia y pérdida de transporte específicas de perfil |
| Retiro y cierre | Obligatorio | Obligatorio | Obligatorio | I13–I14; no veto nuevo, titular legítimo y terminalidad |
| Depósitos y costos técnicos | No inventar depósito positivo | Según perfil | Separar min ADA, colateral, tasas, titularidad y desmantelamiento | I14; diferencias físicas explícitas |
| Reproducibilidad y compatibilidad | Obligatorio | Obligatorio | Obligatorio | I15; versiones, entradas, observación e identidades verificables |

Estado 09A: se prueba un recorrido nominal positivo en Reference y la sensibilidad del verificador a corrupciones. SP-PostgreSQL financiero y SP-Cardano adaptativo: no ejecutados por este contrato. La persistencia PostgreSQL de simulaciones de 08 no satisface la columna financiera. El corpus Cardano histórico conserva su propia evidencia y perfil; no se convierte en un PASS del nuevo contrato. Ninguna fila completa se declara acreditada para los tres motores.

## 2. Contrato de observación y modalidad

`grantflow/conformance/v1`, caso `P-EXT-09A`, perfil `nominal-absolute/v1`. Esquema de ensayo (no ABI operativa). `nominalVector()` entrega los pasos en orden, operación semántica, actores esperados y observación esperada. El adaptador de ensayo ofrece `apply(operation,stepId)` y `observe()`; puede devolver promesas. Este corte admite exclusivamente `Hypothetical`. Los resultados `Applied` deben declarar `effectiveAuthorization:false` y `externalEffect:false`; no son certificación por sí mismos. El adaptador Reference genera consentimientos ficticios del fixture, no usa el actor requerido que devuelve SP para decidir quién consiente. Comprueba la lista requerida y la respuesta real de SP. La adaptación es deliberadamente específica del vector (incluidos O1, O2 y las facultades); no es una capa de aplicación ni un adaptador financiero universal.

El fixture y el verificador no importan AE, GM, SP ni infraestructura. El fixture construye checkpoints esperados a partir de los valores y operaciones de GF-CORE-01; no toma saldos del motor ni usa el verificador como motor de ejecución. Los valores monetarios se transportan como cadenas decimales canónicas sin signo, máximo 256 bits por cantidad en este perfil de prueba; sumas independientes usan BigInt. No se convierte a float. `test-ARS` identifica un activo lógico de ensayo, no ADA ni dinero custodiado. El uso de ARS-centavo y Q=p=q=1 es el control nominal, no una estrategia para forzar una equivalencia física con lovelace. `at` usa segundos hipotéticos; vigencias semiabiertas.

La observación incluye proyecto y origen, denominación, fase y tiempo, autoridades y facultades de revisión, acuerdos y sus versiones/límites/consumos por ámbito, necesidades con destinatarios, beneficiarios, autoridades, valoración y autorización, compromisos con titular de devolución, C/D/R/S, versiones y vigencias, ingresos, recibos de órdenes (líneas, destinatarios, cantidades, consentimientos identificados), revisiones (registro anterior completo y versión nueva), retiros y cierre. Las identidades lógicas de evidencia, partes, facultades y vigencias se comparan. Las colecciones identificadas se ordenan por claves económicas; los históricos mantienen orden dentro de cada tipo y se verifican después de cada transición. El adaptador comprueba ámbito, modalidad, perfil y activo cuando los expone el recibo, y excluye hashes de instantánea e intención de la igualdad económica. La autenticidad criptográfica, vinculación a una transacción física y correspondencia de identificadores de futuros motores son obligaciones adicionales de cada perfil, no propiedades acreditadas por la normalización. No se agrega un campo libre para hacer desaparecer diferencias. Cambiar un total, un término, un actor o un destinatario debe fallar.

`verifyNominalInvariants` reconstruye D, R, P y H desde líneas y recibos, por compromiso, necesidad, acuerdo, categoría y relación; concilia pagos por destinatario, devuelve totales calculados y verifica terminalidad, duplicación de órdenes y evidencias explícitas. `verifyCheckpoint` exige igualdad de todos los campos normalizados con el checkpoint independiente. No es un validador exhaustivo de cualquier historia hostil ni una reimplementación de GM o SP: la validación general de admisibilidad temporal, límites en cada transición, evidencia y atomicidad adversarial corresponde a los vectores siguientes. Las observaciones son datos de ensayo, no una API pública de JSON no confiable.

## 3. Vector positivo

| Punto | C | D | R | S | Efecto verificable |
|---|---:|---:|---:|---:|---|
| Apertura | 0 | 0 | 0 | 0 | acuerdos y necesidades iniciales |
| A1/A2/B1/C1 (4 checkpoints) | 12 | 0 | 0 | 12 | cuatro constituciones, cantidades individuales |
| O1 | 12 | 8 | 0 | 4 | P=3/2/3; H=3/2/3; pago por destinatario |
| Valoración | 12 | 8 | 0 | 4 | V Infra=6, autorización anterior histórica |
| Autorización | 12 | 8 | 0 | 4 | nueva autorización vinculada a V2 |
| Acuerdo A | 12 | 8 | 0 | 4 | A→Infra máximo 2, conserva H_A=3 |
| O2 | 12 | 10 | 0 | 2 | P=3/2/5; H=5/2/3 |
| BeginClosing | 12 | 10 | 0 | 2 | consentimiento explícito del promotor |
| Retiro A1/A2/B1/C1 (4 checkpoints) | 12 | 10 | 2 | 0 | devolución de B1 exclusivamente a foundation, tres retiros sin pago |
| FinishClosing | 12 | 10 | 2 | 0 | todos Retired; déficit Infra=1 M |

M = un millón de ARS; cada M = 100000000 centavos. El cálculo de O1/O2 es manual y factible, no usa el desempate de AE. 16 puntos; no son 16 tests independientes. El recorrido repite intencionalmente el vector económico anterior en una frontera de ensayo diferente; no cuenta las antiguas pruebas otra vez. Se ejecutan ocho tests nuevos: recorrido, controles de igualdad parcial, conciliación adulterada, históricos, orden físico, cantidades y duplicados, modalidad/actor incorrectos, reproducibilidad.

## 4. Continuación de CORE-09 (máximo tres entregas)

09A: este contrato de ensayo inicial y vector positivo nominal. 09B: ampliar corpus con negativos económicos y aritmética dual exacta independiente (ECON-I06), vigencias, autoridad, límites, FULL_REQUIRED, atomicidad, revisión y recuperación; distinguir faltante del modelo de rechazo esperado. 09C: completar contrato de perfiles/capacidades, ejecución y resultados comparables, frontera de evidencia y pruebas AE/GM pertinentes; resolver explícitamente los gaps de Reference necesarios para el perfil común objetivo antes de acreditar conformidad. Los adaptadores financieros se implementan en 10/11; los tres entornos y la comparación final siguen siendo obligatorios. Si una exigencia no es soportada, registrar gap bloqueante, no reducir el perfil para obtener PASS. La elección de nombre/forma del perfil dual final se reserva hasta revisar sus contratos históricos y las condiciones físicas. Nada de 08G.

## 5. Pendientes institucionales aceptados como deuda de producción

No son condiciones para continuar 09: evaluar biblioteca OIDC mantenida en lugar del cliente propio; política de retención de datos económicos en IndexedDB (sin cifrado improvisado ni pérdida de reconciliación); equidad de admisión por principal/workspace y volumen; medir cuatro páginas grandes concurrentes e historial resumido; evaluar rechazo anticipado de append al límite sin violar idempotencia ni versión. También quedan TLS integrado real, mayor cardinalidad SQL, pérdida de almacenamiento, failover y presupuestos públicos. La evidencia de 08F3 acredita laboratorio institucional, no producción. No implementar checkpoints ni trasladar replay íntegro automáticamente a SP-PostgreSQL financiero. No reinterpretar 791→65 ms de ocupación de conexión como mejora universal de duración total.

## 6. Auditoría técnica

Sin dependencias adicionales, migraciones, SQL, I/O externo, locks, cambios de AE/GM/SP, ni acceso a credenciales. El verificador recorre las colecciones y el histórico usando mapas; normalización ordena colecciones O(n log n). Repetir checkpoints completos puede crecer cuadráticamente con longitud del recorrido; está acotado al corpus de ensayo, no al camino de solicitudes públicas. No hay p95/p99 operativos que acreditar ni nueva consulta SQL. Conservar intactos validadores, variantes y evidencia histórica. No ejecutar regresiones masivas sin una razón. Los hashes del snapshot de entrada y el manifiesto acreditan integridad, no autenticidad de la copia ni conformidad financiera.
