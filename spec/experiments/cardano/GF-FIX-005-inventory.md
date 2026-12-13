# Inventario previo a FIX-005 — dependencias del ciclo de vida dual

**Estado:** inventario de diseño; ninguna transición nueva autorizada ni implementada aquí. Basado en GF-ECON-001 §§2–9, especificación SP §5/8.1, auditoría FIX-004A y su adenda, y perfil experimental C2R. No modificar el modelo económico ni asumir que el espacio de Maintenance basta para todas las transiciones. Las ubicaciones siguientes son alternativas de diseño, no selección de validadores ni ABI.

## 1. Lo existente y las dependencias obligatorias

| Ruta C2R | Consumidos protegidos | Referencias financieras | Propósitos | Scripts |
|---|---|---|---|---|
| Liquidación | compromisos, acuerdos, necesidades y predecesor de recibo | raíz | Spend + Mint + Withdraw | Core + Settlement |
| Refund, refund patrocinado | compromiso | raíz | Spend | Core |
| Top-up compromiso | compromiso | raíz | Spend | Core |
| Top-up raíz | raíz | ninguna | Spend + Withdraw cero | Core + Maintenance |
| Top-up acuerdo/necesidad/centinela/recibo | estado objetivo | raíz | Spend + Withdraw cero | Core + Maintenance |

Los propósitos reales se ligan al estado concreto; no hay autoridad genérica por presencia de otro script. La proyección C2R sólo es válida con un Spend y un Withdraw cero exactos y bajo las restantes restricciones C2. No extender a otros propósitos por copia. Registro por referencia de ambos especialistas evaluado sintéticamente; su disponibilidad, registro efectivo y política de desregistro pendientes. Reemplazo de holder por hash no altera derecho, sí cuerpo y posible firma. No hay alta dual autenticada ni ruta terminal acreditada.

## 2. Transiciones pendientes y recursos mínimos a estudiar

| Operación | Efecto y autoridad | Recursos / dependencia necesaria | Restricción arquitectónica |
|---|---|---|---|
| Apertura de proyecto | Identidad única, Open, moneda/Q inmutables, ventanas, facultades, aceptación de titular técnico | seed consumido, Mint NFT raíz y centinelas iniciales según diseño; fondeo y outputs exactos | Core es política; especialista opcional sólo con enlace específico; sin dependencia circular |
| Alta de acuerdo | Identidad estable, categoría/relaciones, reglas y límites acumulados iniciales, consentimiento institucional y técnico | raíz, prueba de unicidad/autenticidad (registro o semilla según contrato), Mint NFT acuerdo | No permitir reiniciar límite por retiro/recreación; no imponer contador global por cada operación |
| Alta de necesidad | Identidad permanente, valoración y autorización inicial, destinatario, modo, titular | raíz, prueba de unicidad autenticada, Mint NFT necesidad | No recrear identidad para borrar P; evaluar reutilización del mecanismo antirreplay |
| Alta de compromiso | C=S>0, D=R=0, acuerdo válido, aportante/titular consienten, contador vivo +1 | raíz consumida, acuerdo pertinente, seed, Mint compromiso, fondeo | Inducción de procedencia, contador exacto; no duplicar límites del acuerdo |
| Ampliación de capital | Aporte efectivo, C y S aumentan igual, consentimiento, no prórroga implícita | compromiso consumido, raíz y acuerdo pertinente | No AE, no reiniciar consumos; distinguir top-up técnico |
| Revisión de acuerdo | Nueva versión autenticada; histórico intacto, límites efectivos y vigencias | acuerdo consumido, raíz y autoridad pertinente | No relabelar pagos antiguos; cambios fuera de facultad exigen consentimiento; medir contención por acuerdo |
| Revisión de necesidad/valoración | V actualizado, P preservado, residual max(0,V-P), exceso explícito | necesidad consumida, raíz, autoridad y nueva evidencia | No crear dinero ni ordenar refund de proveedor; no reiniciar versión o identidad |
| Revisión de autorización | Límite y ventana/versiones autenticadas, P intacto | necesidad consumida, raíz, autoridad y evidencia | Orden obsoleta no reutilizable por defecto; separar V de autorización |
| Revisión de cotización | Razón exacta representable con Q, evidencia y vigencia | raíz consumida, autoridad acordada | No revalorizar históricos, no oráculo automático; invalida refs físicas |
| Revisión de reglas/facultades/ventanas | Versiones y consentimiento conforme a delegación; no ampliar destinos, obligaciones o inmovilización unilateralmente | estado pertinente (raíz/acuerdo/necesidad/compromiso según alcance) | Definir con GM; no permitir actualización dinámica de identidad de scripts |
| Cambio de titular técnico si autorizado | Consentimiento explícito del titular y aceptación del nuevo, depósito intacto | estado consumido; raíz si corresponde | No confundir con top-up ni exigir firma discrecional para refund; no implementar recuperación de clave |
| Inicio de cierre | Open→Closing, facultad anticipada o vencimiento objetivo sin veto | raíz consumida | No depender de AE ni de valoración/autorización económica vigente |
| Retiro combinado del compromiso | Refund íntegro residual y devolución técnica a sus destinos autenticados, Burn NFT, contador -1 | compromiso + raíz consumidos, Mint negativo exacto, pagos separados si titulares distintos | No dejar sucesor vacío; no firma discrecional de administrador/titular; decidir necesidad de especialista sólo con demostración de disponibilidad; mantener derecho a refund independiente |
| Cierre financiero | Closing→Closed con prueba de cero compromisos vivos legítimos y contador autenticado | raíz consumida | No depender de historial externo no autenticado ni reiniciar identidades |
| Retiro acuerdos/necesidades | Depósito al titular técnico, Burn correspondiente sólo cuando no queden derechos pendientes | estado, raíz/garantía terminal, prueba de irreversibilidad | No borrar consumos que permitan recreación ni bloquear compromisos vivos |
| Retiro recibos/centinelas | Recuperación técnica si ya no necesarios para antirreplay | nodos, marcador terminal y Burn; no recorrer historial completo por operación | Conservar evidencia histórica independiente; medir si se puede retirar incrementalmente |
| Retiro raíz / marcador terminal | Depósito al dueño si irreversibilidad probada; en caso contrario marcador mínimo | raíz terminal, Burn y garantía de no recreación | No desaparición mientras autentique derechos; declarar costo residual |
| Retiro/reemplazo de holder de código | Sustituir copia por mismo hash, propietario de holder controla sus fondos | referencia UTxO, firma del propietario según dirección | No equivale a revocación del proyecto; disponibilidad de ruta de refund no garantizada por una copia |
| Desregistro compartido | Recuperación depósito de credencial sólo si segura para todos los proyectos y pactada | Cert y credencial, prueba de ausencia de dependencia o política acordada | No contador global sólo por depósito; no desregistro unilateral; sin aceptación no registro real |

Los nombres y las pruebas exactas de unicidad, permisos y ABI de las rutas nuevas están pendientes de diseño; no se presuponen equivalentes a transiciones nominales históricas. No se afirma que la lista de recursos mínimos sea ya un plan válido de transacción Cardano. Apertura y alta de centinelas deben contemplar todos los registros de identidad necesarios sin permitir duplicados; la emisión única y extinción irreversible forman parte de la misma prueba inductiva.

## 3. Agrupación por dependencia, no por espacio libre

- Core debe controlar identidad/política y custodiar UTxOs; Mint/burn son propósitos bajo esa política. Una comprobación especializada sólo puede delegarse si el propósito correspondiente es obligatorio y específico y no introduce dependencia evitable en recuperaciones legítimas.
- Settlement debe permanecer especializado en liquidación. No mover alta, mantenimiento o cierres a Settlement sólo por disponer de bytes. Medir impacto en todos los Spend/Mint y fee por scripts realmente referenciados.
- Maintenance tiene margen, pero la composición existente no cubre Mint, Cert, múltiples Spend o transición terminal. Evaluar primero agrupación de operaciones de ciclo de vida que necesitan coejecutarse. Si se considera otra especialización, comparar alternativas completas y costo de disponibilidad, registro y capital. No fijar a priori un cuarto script.
- Priorizar garantía inductiva de alta + conservación + retiro irreversible, y ruta terminal combinada sin veto antes de custodia. El refund independiente de C1/C2R no se sacrifica. El objetivo 2+N de inicio/retiros/cierre sigue siendo hipótesis a medir; desmantelamiento y reintentos se contabilizan aparte.

## 4. Condiciones de aceptación para el diseño futuro

Matriz AC-17–28 de adenda y ECON-I01–15: emisión válida y falsa, replay/semilla, contador manipulado, retiros antes/después de vencimiento, destinos funder vs dueño, cambio de titular, ausencia de firma discrecional, root retirada con pendientes, límites históricos y versiones, min-ADA y fondos externos, delegación cruzada por política/estado/propósito, irreversibilidad terminal. Composición real de propósitos, tamaño publicado y presupuesto de cada operación, reservas y auditoría firmada; no usar éxito de fixture como prueba de procedencia. Comparación económica por mezcla de rutas (incluida frecuencia de top-ups), coste inicial separado de capital, riesgo de indisponibilidad y de depósitos no recuperables. Refund pequeño no pierde derecho por inviabilidad económica; medir retirada combinada, destinos distintos y mínimos exactos. Concurrencia de raíz, acuerdo y nodos, reobservación de referencias y reintentos, p95/p99 con campaña y carga real. Sin SQL en los predicados; medir cuando exista persistencia. No reconstruir historial ni introducir dependencia mutable global por conveniencia.

FIX-004D continúa antes de implementar estas transiciones; la distribución física definitiva se decide con evidencia de la siguiente campaña, no por el inventario solo.
