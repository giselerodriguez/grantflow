# GF-CORE-12B3 — Cierre experimental

Fecha: 17/12/2026 UTC.
Estado: CLOSED_EXPERIMENTAL_WITH_OBSERVATIONS.
Dictamen favorable de la responsable del proyecto.
Sin aceptación productiva.

Base: 632ab91156ffa2009dc148119b7a8a9b882e6bd5.

## Alcance e integridad

2405 rutas congeladas preservadas.
Sin modificaciones al producto en esta auditoría.
Instrumentación: 21/21 pruebas.
Campañas integradas: 2/2.
Cinco logs originales exitosos con hashes exactos.
155 cuantiles recalculados mediante nearest rank.

PostgreSQL 17.12, Node 24.16.0.
Control: migraciones 001–021, cálculo directo.
Final: migraciones 001–023, worker, transporte objeto.
Pools de cuatro conexiones, admisión pesada uno,
admisión ligera ocho.

## Resultados integrados

Cuatro fases medidas por variante.

Indicador                     Control       Final
HTTP total                       3659        3467
HTTP 200                         3509        3317
HTTP 503 admission_busy           150         150
Invocaciones SQL externas       13310       12728
Sentencias SQL anidadas        454638      249080
Slots programados                2812        2623
Slots perdidos                      1           4
Deadlocks observados                0           0

Totales excluyen preparación de fixtures,
sondas externas y recuperación posterior.

## Latencia y recursos

Carga mixta: 200 muestras por clase financiera.
Sondas públicas y de sesión a 50/s por ruta.

Indicador                     Control       Final
Pública p95 slot (ms)           33.41       13.99
Pública p99 slot (ms)           50.87       30.64
Sesión p95 slot (ms)            39.68       19.69
Sesión p99 slot (ms)            55.80       31.44
Preparación p95 (ms)            78.18       85.73
Preparación p99 (ms)            98.63      126.47
Expiración p95 (ms)             13.71       13.12
Expiración p99 (ms)             18.18       23.48
Reconciliación p99 (ms)         10.01       17.01
Duración mixta (s)              14.96       16.01
Event loop p95 (ms)             42.30       23.99
Utilización event loop (%)      48.54       26.86
CPU proceso (s)                  8.39       10.34
RSS máximo acumulado (MiB)      303.8       431.4

Cuatro slots tardíos en carga mixta final,
dos públicos y dos de sesión.

Se conserva el worker por aislamiento y capacidad
de respuesta, no por una mejora universal de velocidad.
Las regresiones financieras y el aumento de recursos
son costos explícitos pendientes de dimensionamiento.
No atribuir causalidad exclusiva al worker.
RSS máximo no demuestra fuga de memoria.

## Partitionable

256 líneas, 16 hijos y 48 mutaciones por variante.
Capital desembolsado contablemente: 256.
Reconocimiento: 1536 cuantos.
Saldo restante: cero. Cabeza final: 17.

Indicador                     Control       Final
Duración (ms)                 6782.86     3700.18
SQL anidado                    435577      230106
Buffers top-level            1011664     1011235
Lecturas top-level                  5           5
WAL top-level (bytes)          401231      400956
Aplicar hijo p50 (ms)          149.77       81.85

Reducción de duración: 45.4%.
Reducción de ejecuciones SQL anidadas: 47.2%.

216856 invocaciones finales de
SELECT gf_fin.str(p,k)::gf_fin.ident,
aproximadamente 94.2% del conteo anidado.
Tiempo acumulado registrado: aproximadamente 538 ms.

Se registra concentración de trabajo interno como deuda.
No equivale a viajes de red ni porcentaje del tiempo.
Buffers prácticamente invariantes.
Las fases tienen distinta duración y cantidad de sondas.
No se infieren p95/p99 de las 16 aplicaciones.
No se abre otra optimización en este hito.

## Expiración

Migración 023 acreditada y conservada.
Campaña dirigida anterior, checkpoint 512:
antes de ANALYZE, buffers 108672/2509;
después de ANALYZE, buffers 2669/2541.
Reducciones 97.69% y 4.80%, respectivamente.

Se evita UPDATE en lotes vacíos, sin sustituir
búsqueda real, autorización, locks ni recibos.
No generalizar la reducción máxima a toda carga.

## Seguridad, concurrencia y recuperación

33 tablas ENABLE + FORCE RLS.
Preflight reader, writer, recuperación y operación: PASS.
Privilegio directo indebido: rechazado.
Cuerpos SQL instalados 022/023 verificados por hash.

Por variante: 50 olas de cuatro operaciones.
50 admitidas y confirmadas.
150 admission_busy, sin reenvíos automáticos.
150 NotObserved tras drenar el fixture.
No interpretar NotObserved como ausencia definitiva
en presencia de operaciones todavía en vuelo.

Admisión pesada uno serializa solicitudes por instancia,
incluso para proyectos independientes.
Protección ante sobrecarga acreditada; throughput
financiero concurrente no acreditado.

Final: una respuesta perdida tras COMMIT real,
una conexión descartada, una mutación del primer hijo.
Reconciliación Confirmed sin reejecución.
Comando alterado, scope ajeno, revocación y epoch
anterior rechazados. Recibo recuperado bajo nueva sesión.

Recuperación de dos hijos:
cabeza 3, desembolso 32, reconocimiento 192.
Contención causal observada en PostgreSQL.
Otro workspace progresa independientemente.
No es prueba de throughput HTTP concurrente.

Recuperación transaccional acreditada en el fixture.
No equivale a recuperación ante desastres o failover.

## Dictamen

Arquitectura, contratos y seguridad: favorables
dentro del alcance evaluado y del modelo A.

Fan-out externo nominal: 0/6/7.
Fan-out interno mejorado; deuda conocida.
Costo SQL y latencia: mejoras con regresiones explícitas.
Complejidad: sin nuevas estructuras especulativas.
Concurrencia y escalabilidad: acreditación limitada.

Cierre experimental favorable de CORE-12B.3.
Los tres bloques quedan finalizados.
Se concluye la etapa CORE-12B en su alcance experimental,
sin extender la acreditación a producción.

No se abre un cuarto bloque.
Núcleo económico congelado salvo defecto material.
AE, GM, SP y contratos comunes preservados.
GF-ARQ-002 vigente.

## Limitaciones

Loopback, una máquina, campañas cortas.
Una pareja de configuraciones, carga financiera closed-loop.
Los controles comparan intervenciones conjuntas.
No se acredita causalidad individual exclusiva.
Saturación no equivale a capacidad concurrente máxima.
EXPLAIN representativos, no planes internos completos.
Historial acotado y ruta pública de laboratorio.
No se ejecuta directamente start.mjs de producción.
Sin carga sostenida, failover físico ni SLO productivo.

## Deudas y continuidad

CORE-12C:
- Aplicación integrada y experiencia de usuario.
- Selección explícita de perfil por proyecto.
- Separación efectiva de simulación y operación institucional.
- Recuperación transaccional accesible desde la interfaz.
- Verificación de migraciones en arranque real.
- Despliegue reproducible y gestión segura de secretos.
- Respaldo, restauración y procedimientos operativos probados.

CORE-13:
- Conformidad comparativa Reference/PostgreSQL.
- Dimensionamiento y concurrencia entre proyectos.
- CPU, RSS, pools, workers y presupuestos de recursos.
- Cargas sostenidas, cardinalidades y crecimiento histórico.
- Deuda SQL residual de Partitionable.
- SLO y evaluación del despliegue definitivo.
- Aceptación integral del producto inicial.

Los controles necesarios para producción son obligatorios
antes de autorizarla, independientemente del orden de hitos.

La prioridad pasa a una aplicación completa y utilizable.
No continuar perfeccionando aisladamente el backend
sin un problema material demostrado.
