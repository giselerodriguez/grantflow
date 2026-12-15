#!/usr/bin/env python3
"""Reinicio controlado de PostgreSQL 17 en contenedor/volumen nuevos. Nunca el laboratorio operativo."""
import importlib.util
import sys
sys.dont_write_bytecode = True
import os
from pathlib import Path
import re
import subprocess
import tempfile
import time
import uuid
import hashlib

ROOT = Path(__file__).resolve().parents[3]
spec = importlib.util.spec_from_file_location('c4_lab', Path(__file__).with_name('005_clean_install.py'))
lab = importlib.util.module_from_spec(spec)
spec.loader.exec_module(lab)
lab.MIGRATIONS.append('006_lab_structural_integrity.sql')
NAME = 'grantflow-d5-' + uuid.uuid4().hex
VOLUME = NAME + '-data'
LABEL = 'grantflow.acceptance=' + NAME

def require(ok, message):
    if not ok:
        raise RuntimeError(message)

def docker(*args, env=None, timeout=90):
    result = subprocess.run(['docker', *args], env=env, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=timeout)
    require(result.returncode == 0, 'Docker falló: ' + args[0])
    return result.stdout.decode().strip()

def isolated_port(cid):
    require(docker('inspect', '--format', '{{index .Config.Labels "grantflow.acceptance"}}', cid)==NAME, 'contenedor inesperado')
    require(docker('inspect', '--format', '{{range .Mounts}}{{if eq .Destination "/var/lib/postgresql/data"}}{{.Name}}{{end}}{{end}}', cid)==VOLUME, 'volumen inesperado')
    binding = docker('port', cid, '5432/tcp')
    require(re.fullmatch(r'127\.0\.0\.1:[0-9]+', binding) is not None, 'puerto no aislado')
    port = int(binding.split(':')[1])
    require(0 < port <= 65535 and port != 55440, 'puerto no aislado')
    return port

def ready(cid):
    for _ in range(90):
        result = lab.psql(cid, 'SELECT 1;', check=False)
        if result.returncode == 0 and result.stdout.strip() == b'1':
            return
        time.sleep(1)
    raise RuntimeError('instancia descartable no disponible')

def fingerprint(cid, tables):
    # Sólo filas del laboratorio aislado; no lee el servidor operativo.
    return {t: hashlib.sha256(lab.output(cid, f'SELECT row_to_json(x)::text FROM gf_lab.{t} x ORDER BY row_to_json(x)::text COLLATE "C";').encode()).hexdigest() for t in tables}

def main():
    cid = None
    volume = False
    try:
        docker('image', 'inspect', lab.IMAGE)
        require(docker('volume', 'create', '--label', LABEL, VOLUME) == VOLUME, 'volumen inesperado')
        volume = True
        env = dict(os.environ, POSTGRES_PASSWORD=lab.PASSWORDS['gf_admin'])
        cid = docker('run', '-d', '--pull=never', '--name', NAME, '--label', LABEL,
                     '--publish', '127.0.0.1::5432', '--mount', f'type=volume,source={VOLUME},target=/var/lib/postgresql/data',
                     '--memory', '1g', '--cpus', '1', '-e', 'POSTGRES_USER=gf_admin', '-e', 'POSTGRES_DB=grantflow_lab',
                     '-e', 'POSTGRES_PASSWORD', '-e', 'POSTGRES_INITDB_ARGS=--auth-host=scram-sha-256', lab.IMAGE, env=env)
        require(re.fullmatch('[0-9a-f]{64}', cid), 'ID inválido')
        port = isolated_port(cid)
        print('D5_ISOLATED_CONTAINER='+NAME, flush=True)
        ready(cid)
        require(lab.output(cid, 'SELECT current_database()||\':\'||current_user;')=='grantflow_lab:gf_admin','destino inesperado')
        hashes=[lab.migration(cid,1)];lab.bootstrap(cid)
        hashes.extend(lab.migration(cid,n) for n in range(2,7))
        expected='\n'.join(f'{i}|{h}' for i,h in enumerate(hashes,1))
        require(lab.output(cid,'SELECT version,sha256 FROM gf_lab.schema_migration ORDER BY version;')==expected,'historial distinto')
        print('PASS D5 fresh migraciones 001-006',flush=True)
        workspace=str(uuid.uuid4());principal='d5:'+workspace
        lab.psql(cid,f"BEGIN; INSERT INTO gf_lab.workspace(workspace_id,label) VALUES ('{workspace}','{NAME}'); INSERT INTO gf_lab.auth_principal(principal_id,active) VALUES ('{principal}',true); INSERT INTO gf_lab.auth_workspace_grant(workspace_id,principal_id,active,can_read,can_simulate,can_retire,can_own_receipt) VALUES ('{workspace}','{principal}',true,true,true,true,true); COMMIT;")
        tables=('workspace','origin','event_node','scenario','scenario_step','scenario_view','auth_principal','auth_workspace_grant')
        with tempfile.TemporaryDirectory(prefix='grantflow-d5-') as tmp:
            env=dict(os.environ,GF_D5_PORT=str(port),GF_D5_WORKSPACE=workspace,GF_D5_PRINCIPAL=principal,GF_D5_STATE=tmp+'/state')
            for role,variable in [('gf_lab_reader','GF_POSTGRES_READER_PASSWORD_FILE'),('gf_lab_writer','GF_POSTGRES_WRITER_PASSWORD_FILE')]:
                p=Path(tmp)/role
                with os.fdopen(os.open(p,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'w') as f:f.write(lab.PASSWORDS[role])
                env[variable]=str(p)
            def phase(name):
                result=subprocess.run(['node','tests/restart-lab-fixture.mjs',name],cwd=ROOT/'off-chain/persistence-postgres',env=env,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=90)
                # Sólo marcadores de prueba, no errores del driver ni credenciales.
                print(result.stdout.decode().strip(),flush=True)
                require(result.returncode==0,'fase Node falló: '+name)
            phase('before')
            original=fingerprint(cid,tables+('request_receipt',))
            start=lab.output(cid,'SELECT pg_postmaster_start_time()::text;')
            docker('restart','--time','20',cid)
            ready(cid)
            new_port = isolated_port(cid)
            env['GF_D5_PORT'] = str(new_port)
            print(f'D5_PORT_REBOUND before={port} after={new_port} changed={str(port != new_port).lower()}',flush=True)
            require(lab.output(cid,'SELECT pg_postmaster_start_time()::text;')!=start,'postmaster no reiniciado')
            require(lab.output(cid,'SELECT version,sha256 FROM gf_lab.schema_migration ORDER BY version;')==expected,'historial cambió')
            require(fingerprint(cid,tables+('request_receipt',))==original,'estado cambió tras reinicio')
            print('PASS D5 restart postmaster nuevo, mismo volumen y estado exacto',flush=True)
            phase('after')
            require(fingerprint(cid,tables)=={t:original[t] for t in tables},'reenvío modificó dominio o autoridad')
            require(lab.output(cid,'SELECT count(*) FROM gf_lab.request_receipt;')=='4','cantidad de acuses distinta')
            print('PASS D5 dominio inalterado y solo un nuevo rechazo durable',flush=True)
    finally:
        if cid and re.fullmatch('[0-9a-f]{64}',cid):
            require(docker('inspect','--format','{{index .Config.Labels "grantflow.acceptance"}}',cid)==NAME,'no retirar contenedor ajeno')
            docker('rm','-f',cid)
            require(subprocess.run(['docker','container','inspect',cid],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL).returncode!=0,'contenedor persiste')
        if volume:
            require(docker('volume','inspect','--format','{{index .Labels "grantflow.acceptance"}}',VOLUME)==NAME,'no retirar volumen ajeno')
            docker('volume','rm',VOLUME)
            require(subprocess.run(['docker','volume','inspect',VOLUME],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL).returncode!=0,'volumen persiste')
        if cid and volume:print('PASS D5 contenedor y volumen descartados',flush=True)
    print('PASS D5 reinicio controlado y recuperacion integral',flush=True)

if __name__=='__main__':
    try:main()
    except (RuntimeError,OSError,subprocess.TimeoutExpired) as e:
        print('FAIL D5: '+(str(e) if isinstance(e,RuntimeError) else type(e).__name__),flush=True)
        raise SystemExit(1)
