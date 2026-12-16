# CORE-12A — Obligaciones económicas conjuntas

**Estado:** candidato implementado; Node acreditado; PostgreSQL real pendiente. No cierre formal de CORE-12A ni aceptación de producción.

**Base Git informada:** `1f4f9772658d65f584ffb1137f7f1b0fc913ab98`. Extiende el candidato `dual-adaptive/v2`, no modifica `dual-adaptive/v1`, ni migra proyectos anteriores. GF-ECON-001 §7: una partición no puede omitir obligaciones conjuntas. Este corte concreta un perfil explícito y no sustituye la especificación universal por límites de SQL.

## Contrato candidato

`jointObligations` es un campo opcional de la constitución y de las lecturas del perfil sucesor. Ausencia o lista vacía significa que el protocolo no conoce relaciones conjuntas declaradas; no significa que se haya comprobado la independencia de las obligaciones externas. Ejemplo:

```json
{"jointObligations":[{"groupId":"equipamiento-instalacion","needIds":["N1","N2"]}]}
```

- Identidades del grupo y de las necesidades dentro del mismo proyecto; orden ASCII estricto y sin repetición. Cada grupo tiene al menos dos miembros; una necesidad pertenece a lo sumo a un grupo. Sólo necesidades `FULL_REQUIRED`. Cota máxima 256 grupos y 512 necesidades totales, derivada de la cardinalidad de necesidades del perfil; sin grafos, solapamientos ni anidación.
- La declaración inicial es la versión contractual fija (versión 1 implícita). No se permite agregar, quitar, sustituir miembros o grupos tras la constitución; no se introduce una operación de revisión de pertenencia. Una eventual revisión requerirá contrato versionado, autoridad y consentimiento definidos explícitamente. No se deducen dependencias a partir de categorías o destinatarios. La configuración hereda el modelo de confianza `Configure`: no autentica por sí misma cada obligación externa.
- El residual de cada miembro `i` es `d_i=max(0,V_i-P_i)`. Para una ejecución que toca el grupo `G`, el crédito reconocido agregado de cada miembro debe satisfacer `b_i=d_i`, incluso para miembros no presentes en las líneas (`b_i=0`). Todos los créditos de los miembros pendientes se aplican en una sola orden o ninguno. Un miembro con residual cero no necesita una línea de importe cero y continúa perteneciendo al grupo. No se alteran pagos históricos. Las revisiones autorizadas existentes de valoración y autorización siguen vigentes; no cambian pertenencia. El caso de una valoración revisada a cero es una decisión del perfil de cobertura **residual**, no una prueba de satisfacción jurídica externa.
- El consentimiento vincula la identidad del grupo y los términos de todos sus miembros tocados, incluso si el residual de un miembro es cero. Se conservan los actores de consentimiento de las líneas con pago; no se atribuyen facultades nuevas. Revisiones de términos invalidan evidencias pendientes vinculadas. Las garantías anteriores de versiones, conversiones, máximos, replay y recuperación permanecen vigentes.

## AE, GM y SP

GM comprueba que la selección explícita incluya todos los integrantes de residual positivo de cada grupo seleccionado. El proyector transmite la selección completa a AE; AE mantiene su problema genérico de flujo máximo y el verificador independiente. La selección completa sólo se propone si la cobertura residual de todos los seleccionados es exacta. No se introduce un optimizador combinatorio de subconjuntos ni se promete optimalidad global. Sin selección explícita, se conserva el comportamiento `partial-only`; los grupos `FULL_REQUIRED` no se pagan implícitamente.

Reference comprueba de nuevo la cobertura del grupo contra su estado privado, sin confiar en la propuesta de AE ni en un booleano de GM. PostgreSQL comprueba la suma reconocida mediante un predicado agrupado sobre los integrantes persistidos, en la vinculación de consentimiento tanto al registrar como al consumir bajo lock de proyecto. El consumo ocurre antes de mutar saldos y dentro de la misma transacción. Se conserva la identidad del proyecto, los integrantes desde génesis y los términos revisados en la historia; Reference añade los términos de grupo al recibo hipotético. En SQL la reconstrucción usa el génesis, las revisiones y la huella de vinculación; no se añadió una columna de recibo nueva. Para proyectos sin grupos, se mantiene el objeto de vinculación histórico y las lecturas anteriores.

Partitionable comprueba que las líneas pertenecientes al mismo grupo no se distribuyan entre hijos, aun si un tercero intenta seleccionar otro hijo. Cada hijo vuelve a verificar la cobertura residual de todos los integrantes de los grupos que toca: si el manifiesto omite uno pendiente, ese hijo no puede consentirse ni ejecutarse. No se promete factibilidad global de los demás hijos ni se bloquea necesariamente un hijo independiente por la omisión de otro. La aplicación no propone una selección incompleta ni una división de grupo. No hay reserva global, retroceso automático ni cambio del mecanismo de compromiso compartido.

Si una propuesta económicamente factible no cabe en las 16 líneas de una ejecución indivisible, la aplicación devuelve `Unsupported`, con `atomic_line_limit` o `joint_atomic_line_limit`, conservando la propuesta matemática no autorizada. El límite de 16 es del perfil de ejecución candidato; no niega la validez económica de la obligación ni demuestra que toda asignación alternativa requiera el mismo número de líneas. El caso de 17 necesidades pendientes distintas requiere al menos 17 líneas. No se transforma Atomic en Partitionable automáticamente.

## Seguridad, costo y concurrencia

- `013_joint_obligations.sql` es aditiva. Tabla privada `joint_member`: PK `(workspace_id,project_id,need_id)`, FK a necesidad, índice `(workspace_id,project_id,group_id,need_id)`. Sin grant de tabla a los roles de servicio; funciones internas privadas. La instalación ocurre bajo el lock de configuración y no permite edición posterior desde los puertos.
- Una consulta agrupada adicional al vincular consentimiento sobre líneas, miembros y necesidades de los grupos tocados. Una comprobación agrupada de asignación de hijos por manifiesto; no una consulta nueva por integrante. La lectura incorpora los grupos en el resultado existente, sin nueva llamada de red. Los índices son candidatos, no prueba de planes SQL óptimos. La instalación itera grupos acotados; el camino frecuente conserva las comprobaciones previas.
- Reference construye un índice de pertenencia y comprueba miembros tocados; sin recurrir a historia de liquidaciones para averiguar la pertenencia. No se modifica AE ni el mecanismo de locks. Se preserva serialización por proyecto; las operaciones de retiro y cierre no dependen de la cobertura del grupo.
- Pendientes: EXPLAIN/filas reales, fan-out interno completo, contención, p95/p99, límites de cabeza, cotas de mandatos, continuidad de autoridades y conformidad integral. No se resuelven mediante esta entrega. No acreditar transferencias externas a partir de contabilidad institucional.

## Evidencias

Ocho casos nuevos Node: constitución, selección/insuficiencia, pago Atomic/rechazo, Partitionable, capacidad de 17 miembros, observación/planificación, puerto/recuperación, residual cero y consentimiento. 51 regresiones de CORE-12A ejecutadas por archivo, no contabilizadas como nuevas. Siete grupos SQL preparados: migración y permisos; constitución y rollback; Atomic/selección; Partitionable; capacidad y recuperación; residual cero/consentimiento; carrera de dos órdenes. SQL no ejecutado en el contenedor por ausencia de PostgreSQL/Docker. La prueba SQL sobre lectura y planificación consume la observación real, no una copia simulada. Las expectativas de cantidades se fijan en el corpus sin llamar AE ni SP.
