# GF-CORE-12C1 — Directorio, operador y entrada por perfil

Estado: APPLICATION_DIRECTORY_PROFILE_ENTRY_CANDIDATE. Base: `6ff260f9c32243616c22e37567dec99b1bfc4e74`.

## Alcance de la entrega

Se reutiliza la aplicación Vue: tabla de participantes compartida con el simulador, navegación, identidad, catálogo, configuración y capital. No se modifican AE, GM, SP económico, contratos, procedimientos de capital ni recibos. No se retira la variante nominal histórica.

- Participantes: proyección de acuerdos, necesidades y compromisos de una observación autorizada. Una identidad económica puede tener varios roles. No se infiere identidad jurídica, membresía ni facultad de la coincidencia de identificadores.
- Mis facultades: extensión de `read_project_catalog` en la migración 025, únicamente grants propios en el workspace autorizado. Hasta 256; si hay más, señal de exceso y lista vacía. No se exponen otros principales ni se agregan políticas de acceso a tablas privadas. Los formularios de capital restringen las fuentes y financiadores a las facultades visibles. La autorización definitiva continúa siendo del servidor. La vista puede quedar desactualizada hasta actualizarla; jamás concede autorización.
- Operador institucional: CLI separado del HTTP; altas, desactivación, membresías, vínculos, emisión/revocación y directorio paginado de 50. Reutiliza las siete funciones administrativas 017; sólo añade una función de lectura administrativa. No agrega grants de tablas, columnas, secuencias o funciones administrativas al runtime. El rol administrativo es confiable (modelo A), no un usuario financiero delegado.
- Entrada por perfil: `/profiles` distingue dual-adaptive/v2 contable y nominal-absolute/v1 hipotético histórico. Si el simulador local está iniciado, se enlaza usando `localhost` y la aplicación financiera usa `127.0.0.1`. Los puertos no aíslan cookies; los hostnames distintos sí separan las cookies host-only del perfil financiero. No hay conversión, traspaso de capital ni cambio del perfil de un proyecto existente. El laboratorio nominal usa su servidor y almacenamiento temporal originales.

La entrada por perfil no acredita todavía un catálogo unificado ni la interfaz de simulación dual SP-Reference. Se propone completar esa integración con planificación y simulación en 12C.2, sin equiparar nominal y dual. El directorio privado sólo se administra por CLI; no se presenta como una administración web para usuarios financieros. Los IDs económicos no se vinculan automáticamente al padrón institucional. En la aplicación aún se ingresa el workspace asignado. Estos límites deben permanecer explícitos en el cierre de la entrada.

## Operador separado

Usar exclusivamente una instalación local controlada con 025 y login `gf_fin_operator`, miembro exclusivo de `gf_fin_identity_admin`, sin privilegios elevados, propiedad de objetos o ACL directas. El aprovisionamiento de credenciales y arranque reproducible se acredita en 12C.3. No ejecutar las operaciones siguientes contra una base productiva. No incorporar credenciales administrativas al proceso HTTP, al frontend, a Git ni a logs.

El login usa la base/puerto loopback financiero existentes (`grantflow_financial`, 55441). El archivo de contraseña de 64 caracteres hexadecimales debe ser absoluto, privado (0600), propiedad del operador y distinto de los archivos de ambos pools. Pasar su ruta únicamente al proceso del operador. Ejemplo de consulta (requiere aprovisionamiento previo):

```bash
GF_FIN_OPERATOR_PASSWORD_FILE=/ruta/privada/operador \
  node off-chain/persistence-postgres/identity-operator.mjs directory organizations
```

Comandos admitidos (argumentos de ejemplo, no ejecutarlos automáticamente):

| Comando | Argumentos |
|---|---|
| principal | issuer subject (derivación local de identificador, no alta ni autenticación) |
| set-principal | principal true/false |
| add-organization | organización |
| add-workspace | workspace |
| set-membership | principal organización true/false |
| set-workspace-org | workspace organización true/false |
| issue-grant | principal organización workspace capacidad actor |
| revoke-grant | principal workspace capacidad actor |
| directory principals/organizations/workspaces | cursor opcional |
| directory memberships | principal cursor opcional |
| directory workspaceOrganizations | workspace cursor opcional |
| directory grants | principal workspace capacidad cursor opcional |

Capacidades cerradas: Read, OwnReceipt, Configure, Accredit, Write, Consent, Execute. Read y OwnReceipt requieren actor `workspace`. Derivar el principal de issuer/subject verificados por el operador, no de un nombre visible. Los cursores provienen de `result.next`; páginas vacías o `next:null` no son una garantía de estabilidad del padrón ante cambios concurrentes.

El CLI verifica login/rol/ACL exactos, descarta contexto, usa una transacción y parámetros; no acepta SQL libre. No reintenta COMMIT incierto. Consultar el estado mediante el directorio y los procedimientos administrativos de auditoría antes de decidir cómo continuar. No se añaden recibos administrativos a los financieros. No se usa un pool administrativo en el servidor.

## Rendimiento y seguridad

- Fan-out de catálogo: siete llamadas SQL externas nominales, igual que 024; una selección interna adicional acotada por workspace/principal y PK existente. Sin N+1, COUNT global, nueva tabla, índice, pool ni worker. La consulta administrativa usa keyset sobre las claves existentes: hasta 51 filas para detectar la página siguiente; no se acredita plan ni cardinalidad estimada de PostgreSQL en autoría.
- Participantes y filtro de financiadores: mapas/conjuntos y recorridos de las colecciones de lectura acotadas. No se consulta SQL por participante o navegación de vista. La búsqueda de participantes es local.
- El preflight de `start.mjs` con UI financiera comprueba el hash del cuerpo 025 realmente instalado. Una consulta adicional al arranque, no en cada petición. No es todavía un preflight completo de las 25 migraciones.
- RLS forzado y transacciones vigentes. Sin nuevos locks financieros. Los cambios administrativos reutilizan los locks de 017–019. Ninguna API HTTP administrativa.
- Latencia y capacidad: pendientes de medición integral; no se deducen SLO de pruebas dirigidas.

## Aceptación dirigida

Pruebas Node: `off-chain/tests/gf-core12c1-directory.test.mjs` (9 grupos). Pruebas de regresión por archivo en cliente, capital, catálogo, sesión, HTTP y laboratorio nominal. Compilar Vue financiero, nominal e institucional hipotético. `python3 infra/financial-postgres/test-project-catalog.py --directory` ejecuta sólo la nueva integración 025 en un entorno descartable: ACL, scope, overflow, directorio 50+2, altas, revocación, no resurrección, operador separado, preflight y entrada por perfil. No vuelve a ejecutar campañas de configuración ni capital.

La demo `--demo` instala 025, conserva CONFIG-ENSAYO financiado y muestra `/profiles`; el nominal se inicia sólo si existe su build. Probar Mis facultades, Participantes y selección de perfil. No volver a completar formularios. La demo no es un despliegue productivo. No se acredita un navegador real, compilación Vue o PostgreSQL en autoría; son verificaciones WSL pendientes.
