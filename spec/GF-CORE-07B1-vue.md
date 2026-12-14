# GF-CORE-07B1 — Infraestructura Vue para el laboratorio hipotético

## Alcance

Nueva aplicación independiente en `off-chain/frontend-vue/` (Vue 3, TypeScript, Vite, Tailwind 4, Vue Router y pnpm). El servidor de CORE-07A recibe únicamente un mapa opcional de archivos estáticos; con sus argumentos originales continúa sirviendo la interfaz técnica. La API, el control de cabeza, los límites del catálogo, la escucha local y la CSP no cambian. Los núcleos, el workflow y el laboratorio no se modifican. El proceso de Vue tiene su propio catálogo temporal y puerto 8788; el anterior conserva el puerto 8787. No se comparte memoria entre ellos: exportar/importar mediante CORE-06.

El frontend nuevo habilita laboratorio de proyectos y resumen financiero: selección, actualización, creación explícita de un ejemplo desde la definición del backend, reconstrucción y exportación, consulta de seis indicadores históricos, conteos y procedencia. No habilita edición de contratos, operaciones de gasto, asignación, comparación, ni recuperación. Las ocho áreas restantes son rótulos no interactivos. No hay autoejecución financiera ni datos ficticios de resultados. Los importes de lectura se validan como enteros decimales canónicos y se muestran mediante BigInt; no hay Number para dinero. Los conteos de entidades y operaciones no son importes.

## Diseño

`DESIGN.md` conserva el documento de Stitch y explicita la adaptación. `src/style.css` materializa sus colores de ambos temas en variables CSS, Tailwind compilado y estilos de componentes. Vue Router usa hash routing para evitar ampliar rutas HTTP. Se usa fuente de sistema local en esta etapa, no fuentes remotas. Se limita la carga de activos del build a HTML, JS y CSS locales y rutas exactas; no se sirve código fuente, mapas fuente ni enlaces simbólicos. El mapa se carga al iniciar, no desde parámetros de las solicitudes. La verificación de activos es un control del build propio, no un sanitizador para HTML arbitrario ni una auditoría integral de dependencias. No se ejecuta el dev server de Vite: `dev` compila y sirve por la misma frontera HTTP de 07A. No hay HMR en este corte.

## Verificación

Node >=22.12 y pnpm >=10. Dependencias directas fijadas a versiones exactas, sin lockfile inventado: la primera instalación debe resolver y generar `pnpm-lock.yaml` localmente. Revisar resolución, scripts y auditoría; no aprobar scripts automáticamente ni usar `audit --fix` sin revisar cambios. No incluir `node_modules` o `dist` en Git.

Desde la raíz:

```bash
pnpm --dir off-chain/frontend-vue install --strict-peer-dependencies --ignore-scripts
pnpm --dir off-chain/frontend-vue check
pnpm --dir off-chain/frontend-vue build
pnpm --dir off-chain/frontend-vue test
pnpm --dir off-chain/frontend-vue serve
```

Abrir `http://127.0.0.1:8788/`. Conservar el frontend técnico para las operaciones pendientes. Probar creación de ejemplo (capital 0, demanda 10 M ARS); en otro escenario/proceso o con ID disponible, reconstruir el `base.json` exportado desde CORE-07A (capital y disponible 3 M ARS, desembolsado 0, demanda 10 M ARS). Exportar, verificar temas, navegación y ancho. Las pruebas automatizadas nuevas usan activos sintéticos para comprobar la frontera HTTP; no son pruebas del renderizado Vue. La compilación real y la aceptación visual son condiciones del cierre.

En el entorno de preparación: Node 22.16.0, 11 pruebas nuevas aprobadas, TypeScript global 5.8.3 aprobó `src/api/client.ts` y `src/api/contracts.ts` sin dependencias. Reconstrucción independiente del archivo `base.json` suministrado y reexportación idéntica, sin incluir ese archivo del usuario en el delta. No se ejecutaron suites históricas. No se pudo instalar pnpm ni dependencias (DNS del registro npm inaccesible); no se acredita lockfile, compilación, tipado SFC ni pruebas de navegador. La auditoría de dependencias transitivas requiere instalación local.

## Criterios

Fan-out: selección una consulta, actualización una lista y una inspección si existe escenario; creación del ejemplo/importación requieren operaciones explícitas y refresco posterior. No hay solicitudes por tarjeta ni cálculo AE reactivo. SQL no aplica. Latencia p95/p99 no medida. Control de cabeza existente y catálogo por proceso; no se añade persistencia ni concurrencia entre procesos. Se emplea `shallowRef` para instantáneas de lectura y `computed` para presentación. La evolución de los estados internos de SP conserva las limitaciones documentadas en 04D y 06. No es un despliegue público, autenticación efectiva ni autorización real.
