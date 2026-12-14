# GF-CORE-07A — Interfaz web local del laboratorio

Estado: primer frontend funcional en el perfil `nominal-absolute/v1`, exclusivamente hipotético. No constituye autenticación institucional ni autorización efectiva; no tiene credenciales de liquidación externa. CORE-07A no modifica AE, GM, SP ni las fuentes de CORE-05/06. La aceptación visual en el navegador local sigue pendiente.

## Inicio y pruebas con pnpm

Requisitos: Node.js >=22 y pnpm instalado. Desde la raíz de GrantFlow:

```sh
pnpm --dir off-chain/frontend dev
```

Abrir exactamente `http://127.0.0.1:8787/`. Si el puerto está ocupado, usar `pnpm --dir off-chain/frontend dev 8788` y la URL correspondiente. Ctrl+C detiene el servidor. El paquete frontend no tiene dependencias de terceros: no requiere instalación de paquetes, build, `.env`, MeshJS ni blueprint. Se conserva el `package.json` y el lockfile histórico de `off-chain/`.

```sh
pnpm --dir off-chain/frontend check
pnpm --dir off-chain/frontend test
```

Las pruebas Node usan un puerto efímero de loopback. La prueba visual requiere navegador local. No necesita conexión a Internet con pnpm y Node ya instalados.

## Capacidad y contrato

El servidor es una frontera HTTP local, con activos estáticos enumerados y un catálogo temporal de hasta 16 escenarios. Sus operaciones `list`, `example`, `create`, `inspect`, `fork`, `plan`, `revision`, `closing`, `apply`, `compare`, `export`, `import` y `remove` delegan en CORE-06. Los datos JSON de la frontera representan los BigInt como `{"$bigint":"123"}`; no se aceptan enteros JSON inseguros ni claves de prototipo. La representación canónica del archivo de escenario y su huella pertenecen a CORE-06, no al transporte. La exportación de una comparación conserva el documento de CORE-06. No se implementa una nueva matemática en el navegador. Los indicadores visuales derivan de la vista de aplicación; el formato de pesos ARS-centavo evita convertir los importes a Number. Otros identificadores de unidad se muestran como unidades enteras.

Los comandos se preparan mediante plantillas editables. La definición inicial, las revisiones y las evidencias utilizan JSON explícito. Los botones de campos de evidencia no autentican actores ni emiten consentimiento; el usuario debe revisar los datos y declarar que son hipótesis antes de aplicar. SP vuelve a validar todos los efectos. La creación del escenario de ejemplo no constituye capital.

## Recorrido manual de aceptación (navegador)

1. Elegir **Ejemplo editable** y **Crear escenario** con ID `base`. Capital cero.
2. Seleccionar `CommitFunds` y el acuerdo A. Generar plantilla; editar `commitmentId` a `A1` y `amount` a `{"$bigint":"300000000"}`. Confirmar hipótesis y aplicar. Repetir para A2/A/200000000, B1/B/400000000 y C1/C/300000000. Los valores son centavos. No reutilizar identificadores de hipótesis; las plantillas generan uno nuevo cada vez.
3. Instante 10, orden O1, selección vacía: **Calcular asignación**. Deben aparecer 8 M asignables y 12 M todavía disponibles. Mostrar campos de evidencia, revisarlos, confirmar hipótesis y aplicar. Deben aparecer 8 M desembolsados y 4 M disponibles.
4. Instante 20, `Valuation` para Infraestructura: plantilla y editar `after.amount` a `{"$bigint":"600000000"}`. Preparar, mostrar campos de evidencia, confirmar y aplicar. Renovar `Authorization` para Infraestructura, con `after.limit` igual a 600000000 centavos. Preparar y aplicar explícitamente la hipótesis de consentimiento.
5. Bifurcar con ID `alternativa`, nombre `Revisión del acuerdo A`. En la rama nueva elegir `Agreement`, A, y plantilla. Agregar a `after.categories` el registro `{"categoryId":"infra","limit":{"$bigint":"200000000"},"spent":{"$bigint":"0"}}`; agregar a `after.needs` el registro `{"needId":"Infraestructura","categoryId":"infra","limit":{"$bigint":"200000000"},"spent":{"$bigint":"0"}}`. Preparar y mostrar campos de evidencia. Completar `grantId`/`actorId` según la política inicial: para uni `g1`/`rep-uni`, para partner `g2`/`rep-partner`. Confirmar hipótesis y aplicar.
6. Con `alternativa` activa elegir `base` como comparación, instante 20, ID `COMPARE`. La tabla debe mostrar 2 M asignables en alternativa, 0 en base, y déficits respectivos de 1 M y 3 M; la diferencia indicada es derecha menos izquierda (base menos alternativa en ese orden). Prefijo común de siete operaciones. Exportar el informe.
7. Exportar alternativa, conservar su archivo y huella lógica. Retirar alternativa del catálogo y reconstruir mediante el archivo, opcionalmente con su huella esperada. Deben conservarse identidad, cabeza y resultados. Para liquidar O2, preparar una orden nueva de ID O2 en la alternativa y declarar evidencias. Resultado: 10 M desembolsados, 2 M disponibles. Si se continúa al cierre, el estado final debe conservar déficit de 1 M.

## Seguridad, límites y deudas

Solo escucha en 127.0.0.1. Requiere Host y Origin locales exactos, Content-Type JSON y encabezado de aplicación para POST. No se habilita CORS, no se sirven archivos arbitrarios, y los textos de datos se insertan con textContent, no HTML. CSP restringe recursos a los propios activos. El servidor limita conexiones, cuerpo y catálogo. No se ofrece exposición de red, autenticación, multiusuario ni protección de un proceso frente a otros procesos locales con acceso al mismo puerto. No usarlo para activos reales ni publicar el servidor directamente.

La comparación invoca dos proyecciones. La escritura compara la cabeza del catálogo y aplica el sucesor en un bloque síncrono del mismo proceso. No hay exclusión entre procesos ni persistencia. Las cuotas son operativas, no invariantes económicas. El catálogo puede perderse al detener el servidor; exportar escenarios antes de salir. La cuota de archivo y el tamaño del catálogo no sustituyen un presupuesto de memoria global. Los cálculos y el replay son síncronos y pueden bloquear el servidor local; p95/p99 bajo carga no medidos. Se mantienen las limitaciones de complejidad de SP. CORE-07B puede mejorar formularios, accesibilidad, y experiencia de navegación después de validar 07A, sin duplicar reglas.
