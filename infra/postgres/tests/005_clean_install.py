#!/usr/bin/env python3
"""Aceptación de instalación desde cero. Nunca usa el contenedor/volumen operativo."""
import base64
import hashlib
import hmac
import os
from pathlib import Path
import secrets
import subprocess
import time
import uuid

ROOT = Path(__file__).resolve().parents[1]
IMAGE = 'postgres@sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9'
NAME = f'grantflow-c4-fresh-{uuid.uuid4().hex}'
PASSWORDS = {role: secrets.token_hex(32) for role in ('gf_admin', 'gf_lab_reader', 'gf_lab_writer')}
MIGRATIONS = [
    '001_lab.sql', '002_lab_workspace_privilege.sql', '003_lab_authority.sql',
    '004_lab_domain_rls.sql', '005_lab_identity_privilege.sql',
]


def command(args, *, data=None, env=None, timeout=40):
    return subprocess.run(args, input=data, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                          env=env, timeout=timeout, check=False)


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def scram(password):
    salt = secrets.token_bytes(16)
    salted = hashlib.pbkdf2_hmac('sha256', password.encode('ascii'), salt, 4096)
    client = hmac.digest(salted, b'Client Key', 'sha256')
    stored = hashlib.sha256(client).digest()
    server = hmac.digest(salted, b'Server Key', 'sha256')
    b64 = lambda x: base64.b64encode(x).decode('ascii')
    return f'SCRAM-SHA-256$4096:{b64(salt)}${b64(stored)}:{b64(server)}'


def psql(cid, text, *, role='gf_admin', variables=(), report=False, check=True):
    # Contraseñas efímeras en entorno de proceso, no argumentos ni salida.
    env = dict(os.environ, PGPASSWORD=PASSWORDS[role])
    args = ['docker', 'exec', '-i', '-e', 'PGPASSWORD', cid, 'psql', '-X', '-q', '-A', '-t',
            '-v', 'ON_ERROR_STOP=1', '-h', '127.0.0.1', '-U', role, '-d', 'grantflow_lab']
    for name, value in variables:
        args += ['-v', f'{name}={value}']
    result = command(args, data=text.encode('utf-8'), env=env)
    if check:
        require(result.returncode == 0, f'psql falló para {role}; detalle omitido por seguridad')
    if report:
        # Sólo migraciones y pruebas versionadas, nunca SQL con verificadores SCRAM.
        print(result.stdout.decode('utf-8').strip(), flush=True)
    return result


def output(cid, sql, **kwargs):
    return psql(cid, sql, **kwargs).stdout.decode('utf-8').strip()


def migration(cid, number):
    path = ROOT / 'migrations' / MIGRATIONS[number - 1]
    data = path.read_bytes()
    digest = hashlib.sha256(data).hexdigest()
    psql(cid, data.decode('utf-8'), variables=(('migration_sha', digest),))
    require(output(cid, f'SELECT sha256 FROM gf_lab.schema_migration WHERE version={number};') == digest,
            f'migración {number:03} sin hash esperado')
    print(f'PASS C4 fresh migration={number:03} sha256={digest}', flush=True)
    return digest


def bootstrap(cid):
    # Equivalente a provision-reader.py / provision-writer.py, con credenciales
    # exclusivamente efímeras. No ejecuta los scripts operativos ni toca ~/.config.
    r, w = (scram(PASSWORDS[x]) for x in ('gf_lab_reader', 'gf_lab_writer'))
    psql(cid, f"""BEGIN;
CREATE ROLE gf_lab_reader LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT PASSWORD '{r}' CONNECTION LIMIT 8;
ALTER ROLE gf_lab_reader IN DATABASE grantflow_lab SET default_transaction_read_only = on;
GRANT CONNECT ON DATABASE grantflow_lab TO gf_lab_reader;
GRANT USAGE ON SCHEMA gf_lab TO gf_lab_reader;
GRANT SELECT ON gf_lab.scenario, gf_lab.scenario_view, gf_lab.origin, gf_lab.event_node, gf_lab.scenario_step, gf_lab.request_receipt, gf_lab.workspace, gf_lab.schema_migration TO gf_lab_reader;
CREATE ROLE gf_lab_writer LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS INHERIT PASSWORD '{w}' CONNECTION LIMIT 8;
ALTER ROLE gf_lab_writer IN DATABASE grantflow_lab SET default_transaction_read_only = off;
GRANT CONNECT ON DATABASE grantflow_lab TO gf_lab_writer;
GRANT gf_lab_runtime TO gf_lab_writer;
COMMIT;
""")
    for role in ('gf_lab_reader', 'gf_lab_writer'):
        require(output(cid, 'SELECT current_user;', role=role) == role, 'login SCRAM no acreditado')
    print('PASS C4 fresh bootstrap y logins SCRAM', flush=True)


def main():
    cid = None
    created = False
    try:
        require(command(['docker', 'image', 'inspect', IMAGE]).returncode == 0,
                'imagen fijada no disponible localmente; no se descargará')
        print(f'FRESH_CONTAINER={NAME}', flush=True)
        env = dict(os.environ, POSTGRES_PASSWORD=PASSWORDS['gf_admin'])
        run = command(['docker', 'run', '-d', '--rm', '--pull=never', '--network=none',
                       '--name', NAME, '--label', f'grantflow.acceptance={NAME}',
                       '--tmpfs', '/var/lib/postgresql/data:rw,size=512m', '--memory', '1g', '--cpus', '1',
                       '-e', 'POSTGRES_USER=gf_admin', '-e', 'POSTGRES_DB=grantflow_lab',
                       '-e', 'POSTGRES_PASSWORD', '-e', 'POSTGRES_INITDB_ARGS=--auth-host=scram-sha-256', IMAGE], env=env, timeout=90)
        require(run.returncode == 0, 'no se pudo crear el contenedor aislado')
        cid = run.stdout.decode('ascii').strip()
        require(len(cid) == 64 and all(x in '0123456789abcdef' for x in cid), 'ID de contenedor inválido')
        created = True
        for _ in range(90):
            result = psql(cid, 'SELECT 1;', check=False)
            if result.returncode == 0 and result.stdout.strip() == b'1':
                break
            time.sleep(1)
        else:
            raise RuntimeError('instancia fresca no disponible')
        require(output(cid, "SELECT current_database()||':'||current_user;") == 'grantflow_lab:gf_admin', 'destino inesperado')
        hashes = [migration(cid, 1)]
        # Ejecutar el histórico en su versión original, antes de cambiar privilegios.
        historical = psql(cid, (ROOT / 'tests' / '001_schema.sql').read_text()).stdout.decode()
        require(all(f'PASS {i:02}' in historical for i in range(1, 6)), 'faltan controles históricos 001')
        print('PASS C4 fresh controles históricos 001: 5/5 (regresión)', flush=True)
        bootstrap(cid)
        hashes.extend(migration(cid, i) for i in range(2, 6))
        expected = '\n'.join(f'{i}|{digest}' for i, digest in enumerate(hashes, 1))
        require(output(cid, 'SELECT version,sha256 FROM gf_lab.schema_migration ORDER BY version;') == expected,
                'historial de migraciones distinto')
        require(output(cid, "SELECT count(*) FROM pg_class WHERE relnamespace='gf_lab'::regnamespace AND relrowsecurity AND relforcerowsecurity;") == '9', 'RLS incompleta')
        require(output(cid, "SELECT count(*) FROM pg_policies WHERE schemaname='gf_lab';") == '19', 'políticas incompletas')
        for role in ('gf_lab_reader', 'gf_lab_writer'):
            require(output(cid, "SELECT current_user||'|'||has_database_privilege(current_database(),'TEMP')::text||'|'||pg_has_role(current_user,'gf_lab_runtime','SET')::text||'|'||pg_has_role(current_user,'gf_lab_runtime','USAGE')::text;", role=role)
                    == f'{role}|false|false|'+('true' if role == 'gf_lab_writer' else 'false'), 'privilegio residual')
            require(output(cid, 'SELECT count(*) FROM gf_lab.workspace;', role=role) == '0', 'RLS sin contexto')
        print('PASS C4 fresh esquema final y frontera SQL', flush=True)
    finally:
        if created:
            # Exclusivamente el ID devuelto por docker run en esta ejecución.
            result = command(['docker', 'rm', '-f', cid], timeout=40)
            require(result.returncode == 0, f'limpieza pendiente del contenedor efímero {NAME}')
            require(command(['docker', 'container', 'inspect', cid]).returncode != 0, 'contenedor efímero persiste')
            print('PASS C4 fresh contenedor descartado', flush=True)
    print('PASS C4 instalación limpia 001-005', flush=True)


if __name__ == '__main__':
    try:
        main()
    except (RuntimeError, OSError, subprocess.TimeoutExpired) as error:
        # No exponer env, SQL de bootstrap, stderr de psql ni credenciales.
        print(f'FAIL C4 fresh: {type(error).__name__}: {error if isinstance(error, RuntimeError) else "fallo de infraestructura"}', flush=True)
        raise SystemExit(1)
