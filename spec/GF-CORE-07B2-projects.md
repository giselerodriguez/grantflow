# GF-CORE-07B2 — Escenarios, resumen financiero y participantes

## Alcance

Perfil nominal hipotético. Se conserva el servidor, la API, AE, GM, SP, workflow, laboratorio, DESIGN.md, package.json y pnpm-lock.yaml. Sin dependencias nuevas. El catálogo de Vue incorpora bifurcación explícita desde la cabeza observada, procedencia de la rama y retiro confirmado del catálogo temporal. El retiro no es una operación financiera ni cierra el proyecto; se ofrece exportar previamente. Se conserva la creación desde el ejemplo del servidor y la reconstrucción de archivos propios; el editor completo de definiciones iniciales queda pendiente.

El resumen incorpora valoración total vigente (suma exacta de valoraciones), conservación del capital y cobertura histórica por necesidad. Se contrasta la coherencia de los totales de lectura: capital = desembolsado + devuelto + disponible; suma de pagos por necesidad = desembolsado; demanda y exceso por necesidad coinciden con los agregados del backend. Esto no sustituye los predicados de SP. El gráfico usa coordenadas SVG enteras acotadas a 0..1000, obtenidas con BigInt; solo estas coordenadas se convierten a Number. Los importes reales se conservan exactos y los excesos históricos se muestran incluso si la barra alcanza el máximo. No se ejecuta AE automáticamente ni se presenta cobertura proyectada como histórica.

Participantes se deducen de las relaciones registradas de acuerdos, compromisos y necesidades; cada identidad conserva roles y ámbitos asociados. No es un directorio institucional ni certifica facultades efectivas. Las políticas privadas de revisión/cierre no forman parte de la instantánea HTTP existente. El filtro opera localmente. Sin solicitudes por fila ni por navegación entre las vistas de un escenario ya consultado.

## Verificación

Desde la raíz, sin reinstalar dependencias si el entorno de 07B1 sigue disponible:

```bash
pnpm --dir off-chain/frontend-vue check
pnpm --dir off-chain/frontend-vue build
pnpm --dir off-chain/frontend-vue exec node --experimental-strip-types --test --test-reporter=tap ../tests/gf-core07b2-projects.test.mjs
pnpm --dir off-chain/frontend-vue serve
```

Probar importación de base.json (exportado antes de detener el servidor anterior), resumen, participantes, filtro por uni, bifurcación a alternativa, comprobación de capital y procedencia, exportación de la alternativa, retiro confirmado de la alternativa y conservación del escenario base. El retiro requiere cabeza actual; no hay reintentos ni rebase automático. Las pruebas de Node validan la frontera HTTP y proyección de lectura; no automatizan DOM ni navegación. Verificar también tema claro/oscuro y ancho. No repetir pruebas de incrementos cerrados en esta etapa.

En el entorno de preparación: nueve pruebas nuevas superadas, TypeScript global valida los módulos client/contracts. Importación independiente de base.json conserva 3 M de capital, 3 M disponibles, 0 desembolsado y 10 M de demanda; exportación idéntica. No se incluyen archivos de escenarios personales en el delta. No se ejecutó el compilador SFC ni el build de Vite (dependencias Vue/pnpm ausentes); validación local requerida.

## Criterios técnicos

Fan-out: una inspección por selección, ninguna petición al navegar entre vistas o filtrar; bifurcación/retiro una mutación más lista e inspección posterior si hay escenario. SQL no aplica. Latencia p95/p99 pendiente. Concurrencia: bloqueo de interacción local, control de cabeza en las mutaciones del catálogo; sin exclusión persistente ni multiusuario. Complejidad: agregación por mapas lineal respecto de las relaciones visibles; renderizado acotado por límites existentes, geometría de visualización sin pérdida de los importes. No se modifica CSP ni se agregan CDN. No se amplía el alcance económico ni se acredita seguridad de producción.
