# GF-CORE-07B6B — Aceptación final del simulador nominal hipotético

## Alcance y criterio de cierre

Se preservan AE, GM, SP, laboratorio, API HTTP, frontend técnico 07A, versiones y dependencias. No se incorporan reglas económicas. La aceptación de esta versión requiere integridad del delta, chequeo de tipos y build real, pruebas nuevas por módulo, diagnóstico local, regresión CORE y comprobación del navegador con evidencia del caso integral. No es una aceptación de PostgreSQL, Cardano, seguridad productiva ni conformidad WCAG completa.

## Hallazgos y correcciones

1. A-04: acuses perdidos en creación, bifurcación, importación y retiro del catálogo. Se extiende el tratamiento de `UnconfirmedWrite` a todas esas mutaciones. Se valida la identidad de los acuses, incluyendo la procedencia de una escritura financiera. La lectura de ejemplo fallida antes de enviar la escritura no es una escritura indeterminada. Rechazo explícito coherente no equivale a incertidumbre.
2. A-05: separación entre acuse y actualización posterior. El composable bloquea mutaciones ante resultado incierto o lectura posterior fallida, invalida la vista y conserva un aviso independiente de la navegación. Actualizar es una lectura; se requiere reconocimiento explícito para volver a mutar. Si el estado posterior difiere del acuse, se conserva la necesidad de reconciliación. No se reintenta. El bloqueo es de una instancia de Vue; no es durable, no sincroniza pestañas y no sustituye a la cabeza del servidor.
3. A-06: acceso por teclado y reflujo. Se enfoca el contenido principal después de navegar, el foco del encabezado oscuro utiliza blanco, las regiones con tablas desplazables son enfocables y tienen nombre, y los importes largos pueden ajustarse. Se verificaron pares de colores declarados, no un árbol de accesibilidad renderizado ni conformidad WCAG global.
4. A-07: opciones de ampliación de acuerdos. Se reemplazan búsquedas anidadas repetidas por conjuntos de categorías y necesidades seleccionadas. El renderizado de listas de dominio continúa acotado por el modelo; no se acredita virtualización ni presupuesto DOM para cardinalidades máximas.

## Evidencia automatizada

En el contenedor, las nueve pruebas de transporte/contratos/accesibilidad estática reprodujeron siete fallos sobre 07B6A y pasaron tras las correcciones. El verificador de cuatro exportaciones pasó dos pruebas, incluidas alteraciones. La regresión de los 19 archivos CORE anteriores se ejecutó individualmente: 286/286. El chequeo estricto de los cinco módulos de transporte TypeScript pasó. Los logs originales se incluyen en `acceptance/audit/GF-CORE-07B6B-container-evidence.txt`. El diagnóstico de escala se incluye en `acceptance/audit/GF-CORE-07B6B-container-scale.txt`.

El contenedor no dispone de las dependencias Vue instaladas. No se afirma haber compilado los SFC ni ejecutado las cinco pruebas del composable real. Tampoco se certifica el navegador. Esas comprobaciones deben hacerse en WSL sobre este delta.

## Diagnóstico de escala

Mantiene $12 millones constituidos, 3 necesidades, 3 acuerdos y 2 ramas; subdivide los cuatro aportes originales en 4, 32 o 128 compromisos, sin cambiar sus sumas. Cada combinación de cardinalidad, concurrencia (1 y 4) y acción (inspect, plan, compare, history) mide 100 solicitudes después de 10 de calentamiento. Son 2.400 muestras medidas y 240 de calentamiento. Cada acción realiza una solicitud HTTP; la comparación ejecuta dos proyecciones y el historial obtiene y verifica el archivo completo. No hay escrituras durante las mediciones. Se verifica que las cabezas permanezcan intactas.

El diagnóstico incluye percentiles, utilización del event loop, demora muestreada a 10 ms, bytes del archivo y memoria RSS/heap muestreada del proceso compartido cliente+servidor. La memoria no es un pico aislado ni una medida por solicitud, y la demora no representa directamente el tiempo de bloqueo de una función. Los resultados están afectados por JIT, GC, entorno y orden de ejecución. No se extrapolan a SQL, red pública ni capacidad productiva. El p99 usa el percentil empírico sobre 100 muestras. No se impone un umbral arbitrario.

En la corrida del contenedor, a 128 compromisos y concurrencia 4, p95/p99 en ms: inspect 14,097/16,318; plan 22,298/23,932; compare 45,205/54,917; history 112,237/112,762. El RSS máximo muestreado del proceso en esa serie de historial fue 201,285 MiB. El archivo de 128 operaciones tenía 107.179 bytes. Existe también un p99 de comparación de 116,799 ms para 32 compromisos y concurrencia 4; la curva no es monótona y no constituye una evaluación estable de capacidad. Riesgo conocido: historial completo hasta 16 MiB, reconstrucción síncrona y concurrencia limitada; no trasladar este diseño sin revisión a producción.

## Aceptación manual en navegador (07B6B)

Usar un proceso nuevo, tras exportar los escenarios previos. Instalar de lockfile si hace falta, ejecutar `check` y `build`, arrancar `serve`. Abrir 127.0.0.1:8788. Las siguientes acciones son manuales; registrar resultado real, navegador/versión, fecha, tamaño de ventana y cualquier bloqueo. No marcar comprobaciones que no se realizaron.

### Interfaz y accesibilidad

- Navegar las diez vistas en tema claro y oscuro; sin errores visibles, sin errores JS o CSP en consola al realizar el caso integral.
- Con teclado, Tab desde el comienzo: enlace Ir al contenido, Enter enfoca `main`; navegar a otra vista y comprobar foco; Shift+Tab y Tab permiten retroceder/avanzar; controles y consentimientos con nombres comprensibles.
- En una tabla con desplazamiento horizontal, enfocar la región y desplazar con teclado. Probar reflujo con ventana estrecha o emulación 320 CSS px: no perder acceso a importes, campos o botones. Las tablas pueden desplazarse dentro de su región.
- Intentar calcular y aplicar sin consentimientos; el botón de escritura no debe habilitarse. Cambiar de escenario e instante descarta las propuestas correspondientes. Revisar que los importes históricos no se muestren como proyecciones.
- Para pérdida de acuse y lectura posterior fallida, ejecutar `gf-core07b6b-composable.test.mjs` con Vue real; es una prueba del estado reactivo, no una prueba DOM. Si se observa un problema en el navegador, registrar el escenario y los pasos sin reenviar automáticamente.

### Caso financiero integral y archivos

1. Crear `base` usando el ejemplo. Constituir cuatro aportes en t=0, vencimiento 100: A $3 M, A $2 M, B $4 M, C $3 M; titulares uni, uni, foundation, coop. Capital $12 M y demanda $10 M.
2. Simular t=0: $8 M asignables, $2 M déficit. Confirmar consentimientos y aplicar O1. Resumen: $8 M desembolsados, $4 M disponibles, $2 M demanda; una nueva simulación produce $0 asignables. Exportar base como `base-post-O1.json` (5 operaciones).
3. Bifurcar a `adaptado`. En t=1: revisar valoración de Infraestructura a $6 M, renovar autorización a $6 M; revisar acuerdo A: total $5 M, conservar salud/Salud $5 M, agregar infra/Infraestructura $2 M. Confirmaciones explícitas de val, auth y, para el acuerdo, uni/rep-uni/g1 y partner/rep-partner/g2. Exportar `adaptado-pre-O2.json` (8 operaciones, demanda $3 M).
4. Comparar base frente a adaptado en t=1, sin selección íntegra. Prefijo común 5 operaciones, asignable base $0 frente a adaptado $2 M, déficit $2 M frente a $1 M. Exportar `comparacion.json` antes de aplicar O2.
5. Seleccionar adaptado, simular t=1 y aplicar O2 de $2 M con consentimientos. Iniciar cierre anticipado t=1 con promoter; retirar los cuatro compromisos (B devuelve $2 M); finalizar. Historial de 15 operaciones, fase Closed, capital $12 M = $10 M desembolsados + $2 M devueltos + $0 saldo, déficit económico $1 M. Exportar `adaptado-cerrado.json`.
6. Comprobar que base permanece en su cabeza O1. El verificador CLI recibe los cuatro archivos en el orden anterior. Su resultado acredita el contenido reproducible, no el origen DOM ni la identidad del operador.

Se puede entregar los cuatro archivos a la auditoría o ejecutar desde la raíz:

```bash
node off-chain/frontend-vue/verify-acceptance.mjs /ruta/base-post-O1.json /ruta/adaptado-pre-O2.json /ruta/comparacion.json /ruta/adaptado-cerrado.json
```

## Límites de arquitectura y decisión de cierre

- Fan-out: inspect, plan, compare e history 1 HTTP por ejecución. apply exitoso 1 escritura + 1 inspección; crear añade lectura de ejemplo y actualización del catálogo; otras mutaciones de catálogo añaden list/inspect cuando corresponde. No hay N+1 por fila. En comparación, 2 evaluaciones internas.
- Costo SQL y contención de transacciones persistentes: no aplican al modelo actual. La cabeza del servidor protege escrituras concurrentes; no se prueba durabilidad ni exactamente una vez. Sin promesa de escalabilidad.
- CSP local, rechazo de entradas reservadas y ausencia de `v-html` verificados en el alcance de las pruebas. No es un pentest de producción. No se concede autoridad efectiva.
- El simulador puede aceptarse como referencia nominal hipotética una vez satisfechas las comprobaciones locales y documentado cualquier defecto remanente. No marcar `production_ready`, ni afirmar certificación independiente de accesibilidad o del navegador.
