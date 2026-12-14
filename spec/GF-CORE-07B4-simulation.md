# GF-CORE-07B4 — Simulación y liquidaciones desde Vue

## Alcance

Perfil `nominal-absolute/v1`, exclusivamente hipotético. El formulario solicita una
asignación por acción explícita al endpoint existente `plan`; no altera el reloj,
no reserva capital y no ejecuta un pago. AE verifica el óptimo y SP prepara la
orden de forma independiente. La interfaz no sustituye ninguno de esos controles.

## Flujo de aplicación

1. Seleccionar un escenario e instante hipotético. Sin selección explícita se
   evalúan necesidades divisibles; con selección se evalúan exclusivamente las
   necesidades `FULL_REQUIRED` pendientes elegidas. No se promete optimalidad
   global de subconjuntos.
2. Solicitar `plan` una sola vez. Vincular la respuesta a la instantánea,
   contexto, selección y orden solicitados cuando esos campos están disponibles.
   Una selección inviable muestra la cota superior de la relajación, no una orden.
   Los errores y resultados desconocidos no habilitan desembolsos.
3. Mostrar demanda económica, máximo asignable, corte verificado en servidor,
   déficit, capital sin asignar, capacidad de demanda, capital excluido, líneas
   con destinatarios y cobertura adicional. Los importes siguen siendo BigInt
   transportados como objetos `$bigint`; solo las coordenadas SVG son Number.
4. Si el servidor devuelve `PreparedAllocation`, mostrar la orden exacta, huella
   y actores exigidos. Cada actor requiere una hipótesis de consentimiento
   explícita; el cliente no afirma que esos actores hayan sido autenticados.
5. Aplicar una vez mediante `apply`, usando cabeza observada y orden preparada.
   SP vuelve a verificar la operación. Consultar `inspect` tras éxito. El cliente
   descarta la propuesta al cambiar escenario, instante, selección o al intentar
   escribir; no reintenta, no rebasa y no renueva consentimientos automáticamente.

## Límites y costos

Sin dependencias nuevas ni cambios en el servidor, laboratorio o núcleos. Una
solicitud HTTP por cálculo, una por escritura y una inspección de actualización
tras éxito. No hay solicitudes por fila, ni AE reactivo. Los recorridos de
validación de transporte usan mapas de identidad y agregados; no son una segunda
implementación autoritativa del solucionador o de SP. No verifican de forma
independiente la optimalidad criptográfica ni autentican respuestas fuera de la
frontera HTTP local. La tabla de asignaciones muestra páginas locales de 50 filas;
la cobertura y los consentimientos permanecen acotados por los límites del
protocolo. El catálogo y la ejecución siguen limitados a un proceso hipotético.
La latencia p95/p99 y el comportamiento visual de Vue quedan pendientes de medir.

## Evidencia

`gf-core07b4-simulation.test.mjs`: integración de cliente con servidor real,
12 pruebas; incluye capital cero, 3 M, O1 y O2, selección íntegra viable e
inviable, vencimientos, cabeza obsoleta, respuestas inconsistentes, resultado
matemático sin admisión SP (respuesta construida de control), precisión extrema.
La prueba de respuesta construida valida el tratamiento de ese estado en el
cliente, no fuerza al servidor a alcanzar su límite de historial.
No se repiten las baterías anteriores. Chequeo estricto de los cuatro módulos
TypeScript de transporte ejecutado en el entorno de preparación. Compilación
Vue/Tailwind y aceptación en navegador pendientes de ejecución local con pnpm.

## Aceptación manual

Con el catálogo vacío, crear ejemplo y constituir A1=3 M, A2=2 M, B1=4 M, C1=3 M
(en pesos, t=0, vencimiento=100). En Simulación calcular: 8 M asignables,
2 M de déficit y 4 M sin asignar. Estado registrado: D=0, S=12 M.
Confirmar individualmente auth, coop, foundation y uni, y aplicar la orden:
D=8 M, S=4 M; volver a calcular, resultado cero con déficit de 2 M. Exportar el
escenario antes de apagar el servidor. No hay dinero real ni cierre en este corte.
