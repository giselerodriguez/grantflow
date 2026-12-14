#!/usr/bin/env python3
"""Bootstrap de cuenta lectora local, una sola vez. No modifica el rol runtime."""
import base64
import hashlib
import hmac
import os
from pathlib import Path
import secrets
import stat
import subprocess

home = Path.home() / '.config' / 'grantflow'
assert home.is_dir() and not home.is_symlink()
assert home.stat().st_uid == os.getuid() and stat.S_IMODE(home.stat().st_mode) == 0o700
path = home / 'postgres-reader.password'
admin = home / 'postgres-admin.password'
assert os.environ.get('GF_POSTGRES_PASSWORD_FILE') == str(admin)
assert admin.is_file() and not admin.is_symlink()
assert admin.stat().st_uid == os.getuid() and stat.S_IMODE(admin.stat().st_mode) == 0o600
if not path.exists():
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, 'w') as file:
        file.write(secrets.token_hex(32))
fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
with os.fdopen(fd, 'rb') as file:
    st = os.fstat(file.fileno())
    assert stat.S_ISREG(st.st_mode) and st.st_uid == os.getuid()
    assert stat.S_IMODE(st.st_mode) == 0o600 and st.st_size == 64
    password = file.read()
assert len(password) == 64 and all(c in b'0123456789abcdef' for c in password)
# SCRAM-SHA-256 verifier calculado localmente; nunca enviar el secreto en claro a SQL.
salt = secrets.token_bytes(16)
salted = hashlib.pbkdf2_hmac('sha256', password, salt, 4096)
client = hmac.digest(salted, b'Client Key', 'sha256')
stored = hashlib.sha256(client).digest()
server = hmac.digest(salted, b'Server Key', 'sha256')
b64 = lambda value: base64.b64encode(value).decode('ascii')
verifier = f'SCRAM-SHA-256$4096:{b64(salt)}${b64(stored)}:{b64(server)}'
sql = f"""BEGIN;
CREATE ROLE gf_lab_reader LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT PASSWORD '{verifier}' CONNECTION LIMIT 8;
ALTER ROLE gf_lab_reader IN DATABASE grantflow_lab SET default_transaction_read_only = on;
GRANT CONNECT ON DATABASE grantflow_lab TO gf_lab_reader;
GRANT USAGE ON SCHEMA gf_lab TO gf_lab_reader;
GRANT SELECT ON gf_lab.scenario, gf_lab.scenario_view, gf_lab.origin, gf_lab.event_node, gf_lab.scenario_step, gf_lab.request_receipt, gf_lab.workspace, gf_lab.schema_migration TO gf_lab_reader;
COMMIT;
"""
# Ruta fija; nunca imprimir stdin, stderr ni el verificador incluso ante error.
root = Path(__file__).resolve().parents[2]
result = subprocess.run(['docker','compose','-f','infra/postgres/compose.yaml','exec','-T','postgres',
                         'psql','-X','-q','-v','ON_ERROR_STOP=1','-U','gf_admin','-d','grantflow_lab'],
                        cwd=root, input=sql.encode(), stdout=subprocess.PIPE, stderr=subprocess.PIPE)
if result.returncode:
    raise SystemExit('ERROR provisioning reader; no mostrar SQL ni credenciales. Verificar rol por consulta administrativa.')
print('PASS gf_lab_reader creado; sin membresia runtime ni permisos de escritura otorgados')
