# PostgreSQL de laboratorio — GF-CORE-08B1

> Documento histórico de la migración 001. La secuencia vigente 001–005, la frontera institucional y la campaña aislada de instalación se describen en [GF-CORE-08D1C4](../../spec/GF-CORE-08D1C4-institutional-identity.md). No reaplicar migraciones ni reprovisionar una instancia existente.

Infraestructura local y migración inicial del repositorio de simulaciones. No es SP-PostgreSQL financiero. No modifica AE, GM, SP-Reference, archivos de escenario, frontend ni dependencias Node. Sin datos reales, sin publicación externa.

## Entorno

- PostgreSQL 17.12, imagen local fijada por digest (sin pull automático).
- Compose `grantflow`, servicio `postgres`, contenedor `grantflow-postgres`, puerto `127.0.0.1:55440`, volumen `grantflow_pgdata`. No usar recursos de otros proyectos. Límites iniciales 2 CPU y 2 GiB, todavía no calibrados.
- Credencial de inicialización en archivo privado fuera del repositorio (permisos 0600, directorio 0700). Exportar `GF_POSTGRES_PASSWORD_FILE` con su ruta absoluta en la sesión WSL. Nunca imprimirla ni copiarla al ZIP. La contraseña de inicialización no se rota al reiniciar un volumen existente.
- `gf_admin` es superusuario de bootstrap de esta instancia local; el futuro rol de ejecución `gf_lab_runtime` no permite login ni tiene privilegios de administración. La cuenta de conexión separada se crea cuando se integre el driver; no usar la cuenta administrativa en la aplicación. No se implementa autenticación institucional ni RLS. Los permisos no protegen ante un administrador o host comprometido.

## Ejecución (desde raíz)

```bash
docker compose -f infra/postgres/compose.yaml up -d --wait --wait-timeout 90
bash infra/postgres/migrate.sh
```

Migración 001 de aplicación única, transaccional; registra SHA-256 en `gf_lab.schema_migration`. No ejecutar de nuevo si ya figura instalada; el runner general de migraciones posteriores está pendiente. Un fallo SQL produce rollback y código distinto de cero. El lock advisory solo se usa durante migración, no en las solicitudes de aplicación.

```bash
docker compose -f infra/postgres/compose.yaml exec -T postgres \
  psql -X -v ON_ERROR_STOP=1 -U gf_admin -d grantflow_lab \
  < infra/postgres/tests/001_schema.sql
```

Cinco grupos de controles SQL con fixtures sintéticos y rollback final. No son pruebas de equivalencia económica ni de restauración de escenarios. No se cuentan como pruebas CORE anteriores. Para apagar sin borrar datos: `docker compose -f infra/postgres/compose.yaml stop`. No usar `down -v` ni `prune`.

## Decisiones físicas y alcance de las restricciones

Siete relaciones de dominio más una tabla técnica de migraciones. Las posiciones incluyen el nodo raíz (0). `event_node.operation` conserva el comando completo (incluidas evidencias presentes en el comando) como bytes; snapshot y cabeza separados. No se replica el archivo completo de escenario. Las FKs de cabeza y vista son diferibles para permitir publicación en una transacción. Los índices únicos adicionales de las claves compuestas respaldan FKs; no se agregan GIN ni índices especulativos.

Los dominios validan forma y límites básicos; no certifican canonicalización, hashes, UTF-16 de etiquetas ni integridad semántica. El repositorio debe verificar la correspondencia de génesis/snapshot, continuidad y longitud del prefijo completo, hashes, versión monotónica, retiro irreversible, vista derivada, acuses y límites acumulados mediante el contrato y replay. La base impide referencias cruzadas de origen/ámbito, no implementa por sí sola autorización de lectura por workspace. Los acuses son inmutables para el rol de ejecución. No existe conversión a modalidad efectiva. No hay importes convertidos a tipos numéricos SQL en esta migración.

Pendiente: driver pg y lockfile propios, conexión de mínimos privilegios, API de repositorio, validación de transiciones, acuses, reinicio/replay, pruebas de concurrencia, costo SQL y fan-out. No se expone ninguna escritura de aplicación hasta acreditar esas garantías.

> **GF-CORE-08D2:** migración 006 de integridad estructural (continuidad de pasos, prefijo de procedencia, revisiones y retiro). Aplicar únicamente después de 001–005 y con pools cerrados. Rechaza inconsistencias preexistentes sin reparar ni eliminar datos; no cambia los volúmenes ni las credenciales. Ver [08D2](../../spec/GF-CORE-08D2-structural-integrity.md) y `tests/006_structural_acceptance.py`.
