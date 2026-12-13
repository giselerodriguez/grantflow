# GF-FIX-004C2 — Mantenimiento de estados técnicos e identidad de infraestructura

**Estado:** STATE_MAINTENANCE_SYNTHETIC_VALIDATED_PUBLICATION_BLOCKED. No desplegar.

Base: C1, blueprint candidato acreditado en la evidencia compartida `290935832e8ac8365703c35859a1348404ffe9823dcb43935225d73cebce495a`; Core aplicado `3bf5ec4d2b47d48d1d6da40836e472fff8f56ac303f65304389dd759`, especialista compacto `8cd0e0991443dbc3767f07fe6942f43e692afa65438c6a156fdf91a4`. Autoría sobre snapshot `969c32a5f2e6ffd7b73e29a54627ffdbbcf9d57a` con los deltas B2R y C1; no checkout del cierre C1. Antes de aplicar, consolidar C1; el laboratorio exige su resumen y las identidades previas. No tocar `blueprint/plutus.json` histórico.

## Contrato y alcance

Se incorpora el candidato `project_dual_state_maintenance_probe`, sin cambiar el especialista. Conserva los constructores 0..4 del ABI de C1 (liquidación, seguidor, refund, top-up compromiso y refund patrocinado). Constructor 5 `StateTopup { sponsor, increase, kind }`: kind 0 raíz, 1 acuerdo, 2 necesidad, 3 centinela, 4 recibo. No se utiliza para compromisos. Las dos exportaciones Aiken de funciones privadas no cambian sus cuerpos (`sponsor_funding`, `valid_node`); se exige verificar los hashes históricos. Un ajuste al auditor experimental C1 permite cero o una raíz de referencia, según el plan; su suite de 31 casos permanece aprobada en autoría.

Cada top-up incrementa exclusivamente T a T+I, I>0, acotado a u64; conserva titular, NFT, dirección, datos económicos y versión, enlaces y contenido del registro, y valor completo del estado. No crea capital, reconocimiento, autorización, crédito ni nuevo titular. Se reconstruye y compara exactamente el output anterior y posterior. No se reevalúa la vigencia económica ni el contenido completo de los presupuestos históricos para permitir mantenimiento de derechos existentes; se exige identidad estructural y autenticidad de custodia por NFT/política, cuya procedencia legítima requiere el alta futura. La raíz debe estar Open o Closing, con acuerdo fijo, ventana estructural finita, contador no negativo (puede ser cero), depósito y titular válidos. No se habilita mantenimiento de una raíz Closed en este candidato. No existe todavía el handler que autentica Closing.

Un Spend exacto y una sola entrada protegida; no mint/burn, withdraw, certificados, votos, propuestas ni tesorería; intervalo finito. Aportante explícito y único, firma requerida, inputs ADA puro y cambio exacto del aportante mediante el predicado C1. El incremento y fee se financian externamente. El titular técnico no necesita firmar de nuevo. La aceptación inicial de esta política debe acreditarse en el alta de FIX-005, no inferirse de los estados sintéticos ni de la mera presencia de saldo. El cuerpo debe firmarse realmente y la interfaz debe explicar la atribución del incremento al titular persistente.

## Concurrencia y disponibilidad

| Estado | Raíz | Recurso serializado |
|---|---|---|
| Compromiso C1 | referencia | compromiso |
| Acuerdo | referencia | acuerdo |
| Necesidad | referencia | necesidad |
| Centinela | referencia | centinela |
| Recibo | referencia | recibo |
| Raíz | consume y reproduce | raíz del proyecto |

El top-up de raíz cambia su referencia física aunque no cambie su versión económica ni contador. Cualquier transacción que referencie el UTxO anterior deberá reconstruirse y reauditarse (incluidas autorización, hash de orden y firmas cuando sean aplicables). El centinela/recibo también puede competir con una inserción de registro. Un aportante podría ejecutar incrementos reiterados y provocar invalidaciones de referencias pagando fee e incremento; ese costo no constituye una prueba de ausencia de starvation. Registrar este riesgo para la campaña de contención de FIX-007, antes de custodia real. No se atribuye al mantenimiento de raíz concurrencia ilimitada. No se introduce un contador global ni un veto del titular para resolverlo.

## Infraestructura

El Core aplicado depende de parámetros del proyecto; el especialista compacto es compartible por hash. El auxiliar `selectReference` recibe un conjunto acotado (hasta 16) de observaciones normalizadas de un adaptador confiable, no de un cliente. Exige red, identidad y representación exacta del script ya verificado contra el blueprint aplicado, y estado observado no consumido. Selección determinista lineal; rechazo de duplicados; indisponibilidad explícita si no hay candidato. La comparación de bytes no sustituye la verificación criptográfica de la identidad del script esperado ni la observación de disponibilidad. El laboratorio de recibo reconstruye el cuerpo con un segundo holder sintético del mismo script y excluye el holder obsoleto; no prueba la disponibilidad real de UTxOs. En D debe conectarse al resolvedor canónico, verificar nuevamente la observación antes de construir/enviar y reconstruir el CBOR y sus firmas cuando cambie la referencia. No garantiza publicación o recuperación automática si todos los holders desaparecen. El código verificado permite republicar por hash sin modificar los derechos, sujeto a financiación y publicación admisible.

Registro compartido: el especialista actual sólo acepta RegisterCredential, no desregistro unilateral. Decisión candidata de operación: mantener el registro compartido durante la vida de este perfil, sin prometer devolución de su depósito ni construir un contador global para recuperarlo. Antes de cualquier registro real el financiador debe aceptar expresamente el importe, red, identidad de credencial y ausencia de ruta de devolución en esta versión. `registrationFundingTerms` prepara esa declaración y rechaza aceptación ausente; no acredita firma, ni decide que el depósito sea permanentemente perdido, ni autoriza fondos o envío. No se obtuvo aceptación del financiador. Sin esa aceptación, no habilitar registro real; eventual desregistro seguro requiere un contrato nuevo y justificado. C5H acreditó registro por referencia del especialista histórico, no del nuevo hash; construir/auditar ese certificado con el hash compacto en integración, antes de habilitar registro. Sin mutación del handler B2R ni despliegue.

## Evidencia preparada

41/41 pruebas JavaScript nuevas ejecutadas en Node 22.16.0; regresión C1 31/31 ejecutada por el ajuste del auditor. 32 casos Aiken preparados, no ejecutados en autoría. Los dobles de Mesh prueban representación y forma, no UPLC, min-ADA real o firmas. Laboratorio separado: tamaño e identidad, publicación Core, cinco top-ups unitarios, tres mantenimientos C1 y tres liquidaciones. Las operaciones C1 se prueban sobre el **nuevo hash**, no se repiten ejecuciones del candidato anterior. Los cinco top-ups usan un Spend y ningún Mint/Withdraw; el recibo usa sustitución de holder por identidad. El auditor de forma compara el cuerpo y outputs y el laboratorio mide CBOR definitivo, min-ADA, ejecución Scalus, integridad y comisión. El auxiliar tarifario es el mismo del gate; no se afirma independencia algorítmica ni soporte universal de reglas futuras. C1 margen de mantenimiento 31 lovelace y mínimos exactos: auditoría posterior a firma y revalidación de parámetros siguen obligatorias. La comisión no se paga con principal ni depósito existente.

C1: Core 13812 bytes ledger, cota de publicación 14079, margen 2305; especialista 15535 bytes ledger, cota 15802, margen 582. Si el Core C2 no entra, detener antes de las transacciones y corregir/redistribuir; no forzar dos scripts ni eliminar invariantes. Si pasa, medir las regresiones y reevaluar presupuesto para FIX-005. Fan-out: un estado, raíz de referencia salvo top-up raíz, holder, fondeo y colateral; selección O(n) de hasta 16 observaciones ya resueltas (no equivale a medir consultas de producción). SQL cero. Latencia p95/p99 no acreditada. No se modifica AE ni GM. Sin autenticidad de alta, cierre legítimo, retiro terminal, firma, envío, fase 1 ni despliegue. El candidato no es seleccionable por el producto.


## Resultado local

104 pruebas aceptadas: 72 JavaScript y 32 Aiken.
Compilacion corregida sin errores ni warnings.
Se preservan los dos logs iniciales con warning por
actualizacion redundante de AgreementPosition.

Ocho operaciones de mantenimiento y tres liquidaciones
sinteticas aprobadas.
Sustitucion de referencia acreditada sinteticamente.
No se acredita disponibilidad de holders reales.

Core: 16199 bytes ledger, incremento de 2387 respecto de C1.
Especialista B2R inalterado: 15535 bytes ledger.
Tamano combinado: 31734 bytes.

Publicacion Core RECHAZADA:
16442 bytes reportados por Mesh, limite 16384.
Exceso de 58 bytes.
Cota conservadora proyectada: 16466 bytes.
No se completo la auditoria de publicacion.

Distributed-6: memoria 17093925, margen 406075.
Presupuestos Withdraw preservados en los tres escenarios.
Comision de referencias combinadas: 494412 lovelace.

Se requiere FIX-004C2R antes de continuar a FIX-004D.
Evaluar separacion fisica del mantenimiento sin imponer
un limite artificial de dos validadores.
Preservar la independencia del refund.

El registro compartido sigue condicionado a consentimiento.
No se acredita alta autentica, retiro terminal ni cierre.
No se acredita fase 1, firma, envio ni despliegue.

Evidencia: ../allocation/runs/GF-FIX-004C2-local-summary.json.
