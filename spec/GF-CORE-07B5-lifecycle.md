# GF-CORE-07B5 — Comparación, historial y recuperación/cierre

## Alcance

Interfaz Vue nominal hipotética sobre la API existente. No se modifican AE, GM, SP, el laboratorio, el servidor ni el lockfile. No se incorporan permisos efectivos, persistencia, transferencias reales ni nuevas reglas económicas. Se reutiliza el sistema visual de 07B1–07B4, no una reproducción pixel a pixel de Stitch.

## Comparación

`compare` recibe dos ramas de raíz idéntica y un instante/selección comunes. El transporte verifica ambas identidades observadas, cabezas, prefijo, conservación, diferencias firmadas exactas, estados de proyección y coherencia del informe canónico. Una proyección no disponible permanece nula; no es cero. La comparación exportable puede verificarse con los dos archivos del laboratorio. No se aplican operaciones ni se realiza rebase automático. Al cambiar parámetros o rama se descarta el resultado visible.

## Historial

Consulta explícita mediante una única operación `export`, no una consulta por fila. El cliente valida identidad, cantidad, raíz, cabeza, instantánea, contexto, prefijo y huellas SHA-256 del archivo y de cada paso usando Web Crypto, con el mismo orden canónico de claves. La reconstrucción financiera sigue siendo responsabilidad del laboratorio en la importación; la cadena no constituye prueba de identidad o autorización. La vista pagina 50 operaciones y expone únicamente el detalle solicitado. El archivo completo queda disponible para exportación. El coste de lectura es proporcional al tamaño del archivo más la ordenación de claves por objeto; se mantiene un archivo de hasta 16 MiB y 2048 operaciones en memoria. No es una estrategia de historial productivo.

## Ciclo de vida

El inicio anticipado se prepara mediante `closing` y requiere confirmación individual de todos los actores retornados por SP. Al vencimiento no hay veto; sigue siendo necesaria la confirmación de la transición en la interfaz. La retirada en Open exige vencimiento del compromiso; en Closing se permite retirar compromisos vivos. El comando no incluye importe ni destinatario: SP deriva el residual completo y su titular. Retirar un compromiso de saldo cero no genera un pago ficticio. Solo se habilita finalizar cuando todos estén retirados y el residual sea cero. La demanda pendiente puede subsistir en Closed. Todas las escrituras emplean cabeza observada y la instantánea correspondiente, sin reintentos.

## Caso de aceptación

Desde cuatro compromisos (A1 3 M, A2 2 M, B1 4 M, C1 3 M), O1 registra 8 M; la rama alternativa parte de esa cabeza. Revisar Infraestructura a 6 M en t=1, renovar autorización a 6 M y agregar categoría infra / necesidad Infraestructura a A con máximos de 2 M, conservando máximo general 5 M e históricos. Comparar en t=1: referencia asignable 0, déficit 2 M; alternativa asignable 2 M, déficit 1 M. Aplicar O2 solo en alternativa. Iniciar cierre anticipado, confirmar promoter, retirar los cuatro compromisos y finalizar. Conservación final: 12 M = 10 M desembolsados + 2 M devueltos + 0 M de saldo; déficit 1 M. La referencia queda intacta. El historial de alternativa contiene 15 operaciones. Exportar e importar permite reconstruir el mismo estado, no copiar balances arbitrarios.

## Verificación

Pruebas nuevas de transporte contra el servidor local real, más escenarios de respuesta manipulada, cabeza obsoleta y proyección no comparable. TypeScript estricto de módulos de API en el entorno de preparación. No se ejecutan suites históricas. Compilación SFC y aceptación de navegador pendientes del WSL; p95/p99 no medidos. SQL no aplica. Comparación: una llamada HTTP que ejecuta dos evaluaciones en servidor; historial: una exportación explícita, verificación local; inicio: una preparación, una escritura y una inspección; retiro/finalización: una escritura y una inspección. Sin fan-out por fila, sin reintento ni paralelismo especulativo.

## Base y procedencia

Base reconstruida del snapshot 20261214-021517 y deltas 07B2–07B4, con huellas de 07B4 verificadas. El resumen y log local de 07B4 no fueron entregados al preparar este delta. El manifiesto conserva las huellas de código, manifiesto y lockfile, y exige validar el cierre anterior en el repositorio local antes de instalar: commit esperado, resumen y log committed byte por byte, 12 nombres TAP y EXIT_CODE=0. No se inventa una huella del resumen ausente.
