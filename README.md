# GrantFlow — Protocolo adaptativo de financiación cooperativa

*Adaptive Cooperative Financing Protocol · Cooperar no significa renunciar a la autonomía.*

GrantFlow permite que organizaciones autónomas coordinen recursos para objetivos comunes, acuerden condiciones de financiación, evalúen alternativas y registren la ejecución de lo acordado. Mantiene explícitos los derechos, límites, vigencias y evidencias de cada participante. Una organización puede aportar y beneficiarse; maximizar cobertura no equivale a garantizar equidad.

El protocolo económico es independiente de la infraestructura de ejecución. La primera aplicación institucional utiliza PostgreSQL; Cardano permanece como línea de investigación, no como requisito de arranque del producto.

## Qué funciona y qué falta

| Capacidad | Estado y alcance |
|---|---|
| Núcleo económico `dual-adaptive/v2` | Cierre funcional CORE-12A: acuerdos, compromisos, elegibilidad, valoración, autorización, consentimientos, Atomic y Partitionable, conservación y cierre. |
| SP-Reference | Referencia ejecutable y simulación hipotética. No custodia activos. |
| SP-PostgreSQL | Registro y ejecución contable institucional transaccional; seguridad, recuperación de confirmaciones inciertas y rendimiento acreditados experimentalmente en CORE-12B. |
| Interfaz Vue nominal | Laboratorio hipotético `nominal-absolute/v1`, con escenarios, comparación y exportación/replay. |
| Aplicación financiera Vue | CORE-12C.1: sesión, catálogo, constitución, condiciones iniciales, capital y compromisos acreditados; directorio y selector en validación. Consultar la evidencia de aceptación de la versión ejecutada. |
| Producto integrado | Pendientes acreditación final de entrada, simulación dual, planificación y ciclo financiero en interfaz, catálogo unificado de perfiles y despliegue seguro. |
| SP-Cardano | Investigación histórica preservada; candidato CORE-11B bloqueado físicamente. No se ofrece como infraestructura operativa de esta primera etapa. |

**No hay aceptación productiva.** El registro contable institucional no constituye por sí solo una transferencia externa de activos. La simulación persistida sigue siendo hipotética. El operador de PostgreSQL forma parte del modelo de confianza. CORE-13 debe acreditar la aceptación integral de la aplicación desplegada.

Base experimental consolidada: `55acbf1cb701d1e6eeaa283c1c1223d98f22c136`, con el [cierre CORE-12B.3](spec/GF-CORE-12B3-cierre-experimental.md). La integración 12C no se acredita sólo por instalar o compilar su código.

## Cómo probarlo localmente

Ejecutar desde la raíz. Para las interfaces se requiere Node.js >= 22.12 y pnpm >= 10; las campañas recientes usaron Node 24.16.0 y pnpm 12.29.0. Utilizar los lockfiles existentes. No se requiere wallet ni conexión a Cardano para estos recorridos.

### 1. Laboratorio hipotético

```bash
pnpm --dir off-chain/frontend-vue install --frozen-lockfile --ignore-scripts --strict-peer-dependencies
pnpm --dir off-chain/frontend-vue run dev
```

Abrir `http://127.0.0.1:8788/`. Los escenarios son temporales: exportarlos antes de detener el servidor. Los importes corresponden al perfil nominal, no al perfil dual institucional. Ver [guía Vue](off-chain/frontend-vue/README.md).

### 2. Aplicación contable institucional (laboratorio 12C.1)

Requiere que la versión del checkout incluya 12C.1 y las migraciones 024–025, Python 3 y Docker local operativo. Instala el driver en su paquete aislado y compila la interfaz financiera:

```bash
pnpm --dir off-chain/persistence-postgres install --frozen-lockfile --ignore-scripts
pnpm --dir off-chain/frontend-vue install --frozen-lockfile --ignore-scripts --strict-peer-dependencies
pnpm --dir off-chain/frontend-vue run build:financial
pnpm --dir off-chain/frontend-vue run build
```

```bash
python3 infra/financial-postgres/test-project-catalog.py --demo
```

Abrir la URL `/profiles` loopback que imprime el instrumento. Elegir contabilidad, iniciar sesión e ingresar el workspace `W`. El simulador nominal (si está compilado) se inicia en otro hostname, `localhost`, sin compartir el estado contable. El proveedor OIDC es ficticio, la base y los datos son descartables, no se usan credenciales humanas reales. No exponer este modo fuera de loopback. Terminar con Ctrl+C; si el proceso se interrumpe abruptamente, comprobar la limpieza del entorno de ensayo sin borrar otros contenedores ni volúmenes.

La demo no es el arranque productivo ni una prueba de aceptación visual automatizada. Para la integración SQL/HTTP dirigida, ejecutar el mismo archivo sin `--demo`, después del build.

La administración usa un instrumento separado, no la identidad financiera del navegador. Ver [directorio y operador](spec/GF-CORE-12C1-directorio-perfiles.md).

### 3. Pruebas dirigidas

Ejecutar cada archivo por separado y conservar el resultado real. Ejemplos de regresión del contrato común y seguridad de sesión, sin dependencias de Cardano:

```bash
node --test --test-reporter=spec off-chain/tests/gf-core12a-common-profile.test.mjs
```

```bash
node --test --test-reporter=spec off-chain/tests/gf-core12b1-financial-session.test.mjs
```

Las suites SQL utilizan entornos aislados. La instalación y puesta en marcha definitivas son obligaciones de 12C.3, no un procedimiento productivo ya certificado. No ejecutar scripts Cardano ni usar proveedores públicos como alternativa a una configuración institucional faltante.

## Arquitectura y organización

| Ruta | Responsabilidad |
|---|---|
| `off-chain/allocation-engine/` | AE: factibilidad, solución y certificado matemático. |
| `off-chain/governance-model/` | GM: reglas económicas, vigencias, elegibilidad y facultades. |
| `off-chain/economic-contracts/` | Contratos comunes versionados, no un cuarto motor. |
| `off-chain/settlement-reference/` | SP-Reference: ejecución hipotética. |
| `off-chain/settlement-postgres/`, `infra/financial-postgres/` | SP-PostgreSQL: validación independiente, transiciones y adaptadores. |
| `off-chain/application/`, `off-chain/institutional-http/` | Composición y frontera HTTP institucional. |
| `off-chain/frontend-vue/` | Interfaz de usuario. |
| `off-chain/persistence-postgres/`, `infra/postgres/` | Persistencia, incluidos los escenarios hipotéticos; no confundirla con ejecución contable. |
| `on-chain/`, `devnet/`, `blueprint/`, `off-chain/experiments/`, `off-chain/src/` | Investigación Cardano, herramientas y componentes históricos; no dependencias obligatorias de la aplicación institucional. |
| `spec/`, `infra/conformance/`, `off-chain/conformance/` | Especificaciones, verificadores, fixtures y evidencia. |

AE no autoriza; GM no optimiza ni ejecuta; SP no confía en una decisión de la interfaz ni en un booleano de GM. La aplicación coordina sin adquirir facultades económicas. No se cambia el perfil ni el nivel de garantías por fallback automático.

## Seguridad y operación

Modelo institucional A: operador confiable, pools separados con mínimo privilegio, RLS forzado, contexto transaccional y revocaciones serializadas con la autorización definitiva de escritura. La identidad institucional y las facultades económicas son distintas. Las cantidades son enteras exactas y las conversiones y versiones históricas se conservan.

Ante una confirmación incierta, reconciliar el comando exacto y su recibo bajo autorización vigente; no repetir automáticamente. `NotObserved` no demuestra ausencia definitiva con operaciones en vuelo. Las credenciales, tokens, archivos `.env` reales y claves privadas quedan fuera de Git. El ejemplo `off-chain/.env.example` corresponde a Cardano histórico, no a la configuración financiera.

## Documentación y continuidad

- [GF-ARQ-002: decisión arquitectónica vigente](spec/GF-ARQ-002.md).
- [GF-ECON-001](spec/GF-ECON-001.md) y [GF-ECON-002](spec/GF-ECON-002.md): fundamentos económicos.
- [Cierre funcional CORE-12A](spec/GF-CORE-12A-cierre-funcional.md).
- [Seguridad institucional](spec/GF-CORE-12B1-seguridad-institucional.md) y [recibos operativos](spec/GF-CORE-12B2-recibos-operativos.md).
- [Cierre experimental CORE-12B.3](spec/GF-CORE-12B3-cierre-experimental.md): resultados, regresiones y deudas.
- [Integración 12C.1](spec/GF-CORE-12C1-integracion-aplicacion.md) y [guía Vue](off-chain/frontend-vue/README.md).
- [Cierre negativo de Cardano CORE-11B](spec/GF-CORE-11B-cierre-negativo.md).
- [Política de conservación y organización](spec/GF-REPO-001.md), [instrucciones de desarrollo](AGENTS.md).

12C completa la aplicación y el despliegue; CORE-13 evalúa conformidad, capacidad, seguridad operativa y aceptación. No reabrir el núcleo ni optimizaciones acreditadas sin un defecto material. Los documentos históricos permanecen disponibles en Git; la portada anterior se conserva íntegra en `55acbf1` (`git show 55acbf1:README.md`).
