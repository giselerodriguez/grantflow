# GrantFlow — Auditoría técnica de la implementación 04-B

**Fecha:** 10-12-2026 · **Estado:** revisión interna estática y regresión unitaria; no certificación de seguridad.

## 1. Alcance y evidencia

- ZIP `grantflow-implementation-04b.zip` superpuesto a los paquetes 02 modular, 03-A/B/C y 04-A; no se inspeccionó directamente el árbol WSL del usuario ni se cotejó su hash.
- Logs `Texto pegado(9).txt` y `Texto pegado(10).txt`: 175 y 208 PASS, respectivamente. Comparación por módulo y nombre: 164 mediciones iguales a la precisión reportada, 11 incrementos, 0 regresiones funcionales observadas. Máximos: CPU +3,17 %, memoria +7,81 %.
- SP v0.2, especialmente SP-I04, SP-I05, SP-I06, SP-T08 y contrato de integración v1 propuesto.
- No se ejecutó Aiken localmente ni se evaluaron transacciones compiladas contra un ledger.

| Prueba | CPU anterior | CPU actual | Memoria anterior | Memoria actual |
|---|---:|---:|---:|---:|
| Apertura | 124,52 M | 124,52 M | 381,86 K | 381,86 K |
| Registro compromiso mint | 198,25 M | 198,25 M | 519,63 K | 519,63 K |
| Registro compromiso spend | 110,96 M | 113,45 M | 267,79 K | 283,32 K |
| Registro necesidad mint | 423,26 M | 423,26 M | 1,02 M | 1,02 M |
| Registro necesidad spend | 189,51 M | 192,08 M | 401,81 K | 416,25 K |
| Lote 2×2, cuatro líneas | — | 1,57 B | — | 3,94 M |
| Tres seguidores (una prueba) | — | 401,61 M | — | 1,16 M |

Son costos de las pruebas completas, no exUnits de los scripts de una transacción real. No sumar ni extrapolar para fijar el límite operativo.

## 2. Propiedades observadas

`settlement.ak:51–78` comprueba líneas positivas, pares únicos y estados auténticos; `84–125` agrega débitos y créditos y comprueba sucesores, firmas y pago exacto. `128–165` exige que todas las entradas del script/política participen y tengan redeemers compatibles. `170–184` vincula seguidores a un ancla consumida del mismo script que declara BatchSettlement. El ledger debe ejecutar todos los spend pertinentes. No se detectó un camino de extracción no autorizada en esta revisión estática bajo los supuestos de autenticidad histórica, unicidad de tokens, ausencia de colisiones criptográficas y reglas del ledger. No constituye una demostración exhaustiva.

Por cada necesidad se exige un pago único, con etiqueta (dominio, política, referencia del ancla, clave económica), valor exacto y dirección de clave aprobada. Los sucesores tienen dirección de script, NFT y valor exactos. Por tanto no hay una salida de pago que satisfaga dos necesidades de clave distinta en el lote. La suma de débitos y créditos coincide porque ambos se derivan del mismo conjunto de líneas. La semántica de origen es contable; ADA es fungible.

## 3. Hallazgos

| ID | Prioridad | Hallazgo | Acción |
|---|---|---|---|
| GF-B01 | Alta | `types.ak:73–91`, `settlement.ak:112–118,145–165`: order_ref es un UTxO, no OrderId semántico estable. Impide repetir el gasto de la misma entrada, no reconstruir y volver a firmar la misma orden con sucesores. SP-I06 no completo. | Definir ID estable y contenido canónico, consumo único autenticado, idempotencia off-chain y pruebas de reconstrucción. |
| GF-B02 | Alta | `policy.ak`, `settlement.ak:74–76,94`: igualdad de categoría y firma de transacción no prueban todas las condiciones del acuerdo. No hay evidencia semántica independiente ni perfil normativo verificable más allá de la categoría. | Perfil cerrado y explícito, rechazo de capacidades no soportadas, vínculo de autorización con contenido, autoridad y contexto. No interpretar texto contractual automáticamente. |
| GF-B03 | Alta | `settlement.ak:122–124`: el pago debe ser exactamente delta en ADA; si está bajo el mínimo de salida, el ledger rechaza. Depósitos fijos en sucesores y en registro pueden impedir transiciones cuando aumenta el mínimo. | Definir cantidades pagables o aportes técnicos separados y top-up autorizado; no redondear ni reducir principal. |
| GF-B04 | Alta | `settlement.ak:51–165`: recorridos repetidos; max_lines=16 no demuestra que quepa en los límites del ledger. | Benchmarks por forma de lote, entradas ajenas, salidas, firmantes, exUnits por propósito y tamaño CBOR; ajustar límite por evidencia. |
| GF-B05 | Alta | `project_settlement_test.ak:84–137`: pruebas llaman handlers directamente; fixture conserva 138 ADA de entrada/salida, pero no modela fee, colateral, firmas verificadas ni ejecución ledger. | Devnet con transacciones reales y todos los redeemers; fixtures con fee, change, colateral y mínimos. |
| GF-B06 | Media | `settlement.ak:149`: el ancla depende de la primera línea. Reordenar líneas puede cambiar identidad técnica y etiquetas. | Canonicalización semántica independiente de orden y referencias UTxO; ancla técnica separada. |
| GF-B07 | Media | `settlement.ak:151–165`: raíz de referencia no se consume, pero registro de compromisos y futuro cierre sí la modifican. | Ensayos de conflictos entre registro, cierre y liquidación; reconstrucción y revalidación, sin reintentos automáticos de órdenes no conciliadas. |
| GF-B08 | Crítica para producción | `project.ak:23–56`: no hay cierre, refund ni recuperación de depósitos. Capital remanente sin ruta de devolución. Hallazgo heredado de 02. | Implementar ciclo de vida y recuperación antes de fondos reales. |
| GF-B09 | Media | Pruebas negativas con `fail` aceptan fallas por razones distintas a la pretendida. No hay ensayos de límite 16/17, lotes 1×1 o sucesivos integrados, ni pruebas basadas en propiedades del lote. | Pruebas aisladas de condiciones, mutaciones consistentes, propiedades y verificación de composición en ledger. |
| GF-B10 | Media | `settlement.ak` mezcla autenticación de outputs, agrupación, pagos y delegación. `need.ak` también autentica necesidades con lógica similar. | Separar autenticación de estados y pagos cuando exista reutilización concreta; mantener aritmética y política en módulos existentes; no fragmentar scripts por defecto. |

### Ejemplo de GF-B01

Compromiso de 100, necesidad de 100, orden comercial por 30. El primer pago deja 70 de saldo y 30 pagado. El ledger impide reutilizar los UTxOs consumidos. Con los sucesores y nuevas firmas, una reconstrucción de la misma intención económica por 30 puede volver a satisfacer los predicados, dejando 40 y 60 respectivamente. No es robo sin firma ni un replay del mismo cuerpo de transacción; es ausencia de unicidad persistente de la identidad de negocio. El mismo importe puede ser legítimo en una orden distinta. No identificar órdenes únicamente por importes o por hash de líneas.

## 4. Costos y concurrencia

Sean L líneas, I entradas, O salidas, P estados participantes, R redeemers, S firmantes y Q referencias. En el ancla: unicidad O(L²), resolución y autenticación de pares O(L·I), búsqueda de raíz O(Q), filtrado de participantes O(I) y validación O(P·(L+O+R+S)) como cota de recorridos, no modelo exacto de exUnits. Cada seguidor busca su propia entrada y el ancla y consulta redeemers: O(I+R). El total depende también de los tamaños de valores y datums. No hay acceso al historial de obligaciones. Con L=16 puede haber 32 estados financieros distintos; antes de change, hasta 48 salidas de estados y pagos si son 16 pares disjuntos. No confundir límite de líneas con límite de UTxOs o presupuesto de ejecución.

Fan-out on-chain: sin consultas de red; no equivale a una única ejecución de script. SQL: no implementado; medir resolución en lote de referencias y estados, evitar N+1, EXPLAIN ANALYZE. Latencia: sin medición p95/p99; separar preparación, evaluación, firma, envío, confirmación e indexación. Concurrencia: sin escritura de raíz durante settlement; conflictos por compromiso/necesidad compartidos y por consumo de referencia raíz. No introducir un lock global para registrar órdenes sin comparar alternativas.

## 5. Pruebas de aceptación prioritarias

1. Lotes 1×1, 1×N, N×1, N×N; mismos y distintos destinatarios; pagos sucesivos válidos con acumulación real.
2. Mismos UTxOs reusados; reconstrucción con mismo ID de orden y sucesores; ID distinto legítimo; permutación de líneas; cambio de importe/destinatario manteniendo evidencia.
3. Dos anclas de misma política, seguidor omitido del lote, ancla de otra política, ancla sin token, nodo/raíz como seguidor, pago compartido entre proyectos y transacciones con entradas ajenas.
4. Límites de 16 y 17 líneas; lotes densos y dispersos para 1, 2, 4, 8, 16; presupuesto real CPU/memoria y CBOR; costos de cada seguidor por separado.
5. Fee y colateral reales, salida bajo mínimo ADA, depósito insuficiente tras actualización, rechazo atómico de una línea inválida.
6. Concurrencia sobre estados disjuntos/compartidos, cambio de raíz por registro o cierre; reconciliación e idempotencia tras respuesta incierta.

## 6. Referencias técnicas

- Aiken, Tests: https://aiken-lang.org/language-tour/tests
- Aiken, Benchmarks: https://aiken-lang.org/language-tour/bench
- Aiken, Common Design Patterns: https://aiken-lang.org/fundamentals/common-design-patterns
- Cardano, Transaction context: https://developers.cardano.org/docs/developers/onboarding/lectures/intermediate/transaction-context/
- Cardano, Exchange integrations (mínimo ADA): https://developers.cardano.org/docs/developers/exchange-integrations/

## 7. Dictamen

Aprobación unitaria experimental; no aprobación de producción ni conformidad plena con SP v0.2. Conservar baseline 04-B identificada como experimental, con esta auditoría. Priorizar identidad semántica y protección anti-repetición, pruebas de composición y mediciones reales, perfil explícito y ciclo de devolución/cierre antes de considerar despliegue. No se modificó código en esta revisión.
