# GrantFlow — Simulador nominal hipotético (Vue)

Interfaz local de referencia para el protocolo adaptativo de financiación cooperativa. Cooperar no significa renunciar a la autonomía.

## Requisitos y ejecución

Node.js >= 22.12 y pnpm >= 10, según `package.json`. La instalación histórica fue validada con Node 24.16.0 y pnpm 12.29.0. Desde la raíz del repositorio:

```bash
pnpm --dir off-chain/frontend-vue install --frozen-lockfile --ignore-scripts --strict-peer-dependencies
```

```bash
pnpm --dir off-chain/frontend-vue check
```

```bash
pnpm --dir off-chain/frontend-vue dev
```

El último comando compila, valida los activos locales y sirve la aplicación en `http://127.0.0.1:8788/`. Para reutilizar un build verificado, `pnpm --dir off-chain/frontend-vue serve`. No hay CDN, HMR, wallet, `.env` ni acceso a preprod desde este simulador. El servidor técnico 07A permanece como referencia independiente; sus escenarios no se comparten con el proceso Vue.

## Alcance

Diez vistas: laboratorio de escenarios, resumen, participantes, necesidades, acuerdos, compromisos, simulación, comparación, historial y recuperación/cierre. La constitución y las revisiones son hipótesis explícitas. La propuesta matemática de AE no es una reserva; SP valida la transición. GM conserva los límites acumulados y las versiones. El estado financiero se conserva incluso con demanda insatisfecha al cerrar.

La interfaz admite el perfil `nominal-absolute/v1`, con importes exactos en centavos y tiempo hipotético entero. No implementa custodia real, autenticación efectiva, persistencia, contabilidad dual, editor general de génesis ni garantías de rendimiento productivo. Las facultades se ingresan como identificadores de la política existente; no se conceden desde la vista.

El catálogo es temporal (16 escenarios). Exportar antes de detener el proceso. Las ramas son hipótesis independientes, no duplicaciones de fondos reales. Eliminar un escenario del catálogo no es recuperar fondos. Los archivos se reconstruyen por replay con la identidad de implementación, no mediante la asignación de saldos arbitrarios. Las huellas no son firmas.

## Resultado indeterminado

Una respuesta HTTP perdida o incompatible después de una mutación no demuestra que esta haya fallado. La interfaz invalida la vista, mantiene un aviso de reconciliación y bloquea nuevas mutaciones dentro de la instancia Vue. Actualizar el catálogo; consultar el escenario y su historial; reconocer explícitamente el resultado antes de continuar. Nunca reenviar automáticamente un comando. Si el acuse llegó pero la lectura posterior falla, se informa que la escritura fue confirmada y que la vista no pudo actualizarse.

Este bloqueo no es durable ni compartido entre pestañas: si se recarga la aplicación, se debe comprobar el estado antes de operar. La cabeza observada sigue siendo el control autoritativo del servidor, no el bloqueo visual. No garantiza exactamente una vez entre procesos.

## Aceptación y diagnóstico

Los archivos `../tests/gf-core07*.test.mjs` contienen las pruebas de referencia. Ejecutar por archivo, no en una pasada indiscriminada. El informe `../../spec/GF-CORE-07B6B-acceptance.md` (desde este directorio) define el alcance, la aceptación manual y las evidencias requeridas. El microbenchmark `benchmark-scale.mjs` mide HTTP local y cálculo en el mismo proceso; excluye DOM, SQL y red pública. No tiene presupuesto productivo ni umbrales de aprobación de latencia.

`verify-acceptance.mjs` reconstruye cuatro archivos exportados del caso integral y reproduce el informe de comparación. Verifica estados y huellas, no acredita por sí solo el uso de la interfaz ni la identidad de quien exportó.

## Perfil financiero institucional (CORE-12C.1, integración candidata)

No sustituye el laboratorio descrito arriba. La compilación financiera se genera en otra ruta y exige sesión `InstitutionalAccounting` del servidor financiero, no `Hypothetical`.

```bash
pnpm --dir off-chain/frontend-vue run check
pnpm --dir off-chain/frontend-vue run build:financial
pnpm --dir off-chain/frontend-vue run test:financial
```

El build `build/financial/` no se sirve mediante `frontend-vue/server.mjs`, que sigue siendo exclusivo del laboratorio. La integración usa `institutional-http/start.mjs` en el modo explícito `GF_INSTITUTIONAL_PROFILE=financial-v2`, `GF_INSTITUTIONAL_UI=1` y la base financiera configurada mediante los secretos y OIDC preexistentes. Requiere 001–024 instaladas fuera de servicio y el permiso de catálogo exacto en el lector. Sin estos requisitos, no arranca. No usar la base de simulación ni aplicar la migración 024 automáticamente sobre una base operativa. El modo de API anterior con 001–023 sigue disponible sin interfaz; el perfil con 024 requiere la variante de catálogo explícita (actualmente la configuración UI financiera).

El recorrido actual permite entrar a un workspace asignado, consultar páginas de proyectos, abrir un proyecto con su primer acuerdo y observar capital, acuerdos, necesidades y compromisos del registro real. La identidad de la organización no se equipara al actor económico. La apertura requiere además permiso de recibos propios y una reserva local de la solicitud exacta. No se reenvía una apertura cuyo resultado es incierto. `NotObserved` no autoriza descartar ni repetir. El almacenamiento local no es una garantía de recuperación ante pérdida del navegador; no contiene tokens y no debe utilizarse en equipos compartidos.

Prueba de integración descartable (requiere build y dependencias del driver ya instaladas):

```bash
python3 infra/financial-postgres/test-project-catalog.py
```

La prueba carga el build, realiza OIDC local, usa el cliente real y PostgreSQL sobre un contenedor efímero, y comprueba apertura y recuperación de respuesta HTTP perdida sin duplicación. No ejecuta Vue en un navegador, no instala un entorno productivo ni acredita el arranque `start.mjs` completo. La configuración económica general, administración guiada de participantes, compromisos, selector integrado de perfiles y demás capacidades de CORE-12C continúan pendientes.

Para abrir la interfaz con una identidad **de ensayo** y una base PostgreSQL nueva y descartable:

```bash
python3 infra/financial-postgres/test-project-catalog.py --demo
```

Abrir la URL loopback que imprime, iniciar sesión e ingresar el espacio `W`. El proveedor local de ensayo concede únicamente la identidad `gf-ui`; no comprueba credenciales humanas ni constituye un proveedor para producción. Usar exclusivamente datos ficticios. Ctrl+C termina normalmente el servidor y elimina el contenedor y volumen de ensayo; una interrupción forzada puede requerir limpieza manual. La opción demo no se incorpora al arranque productivo.
