#!/usr/bin/env python3
"""Baseline E1: contenedor y volumen efímeros, misma imagen y límites SQL del laboratorio."""
import importlib.util, sys, os, re, json, subprocess, tempfile, uuid, platform
from pathlib import Path
sys.dont_write_bytecode=True
ROOT=Path(__file__).resolve().parents[3]
spec=importlib.util.spec_from_file_location('d5_lab',Path(__file__).with_name('009_restart_lab.py'))
d5=importlib.util.module_from_spec(spec);spec.loader.exec_module(d5)
d5.NAME='grantflow-e1-'+uuid.uuid4().hex;d5.VOLUME=d5.NAME+'-data';d5.LABEL='grantflow.acceptance='+d5.NAME
lab=d5.lab;docker=d5.docker;require=d5.require

def main(raw):
    cid=None;volume=False
    try:
        docker('image','inspect',lab.IMAGE)
        require(docker('volume','create','--label',d5.LABEL,d5.VOLUME)==d5.VOLUME,'volumen inesperado');volume=True
        env=dict(os.environ,POSTGRES_PASSWORD=lab.PASSWORDS['gf_admin'])
        cid=docker('run','-d','--pull=never','--name',d5.NAME,'--label',d5.LABEL,'--publish','127.0.0.1::5432','--mount',f'type=volume,source={d5.VOLUME},target=/var/lib/postgresql/data','--memory','2g','--cpus','2','-e','POSTGRES_USER=gf_admin','-e','POSTGRES_DB=grantflow_lab','-e','POSTGRES_PASSWORD','-e','POSTGRES_INITDB_ARGS=--auth-host=scram-sha-256',lab.IMAGE,env=env)
        require(re.fullmatch('[0-9a-f]{64}',cid),'ID inválido');port=d5.isolated_port(cid);d5.ready(cid)
        print('E1_ISOLATED_CONTAINER='+d5.NAME,flush=True)
        require(lab.output(cid,"SELECT current_database()||':'||current_user;")=='grantflow_lab:gf_admin','destino inesperado')
        hashes=[lab.migration(cid,1)];lab.bootstrap(cid);hashes.extend(lab.migration(cid,n) for n in range(2,7))
        require(lab.output(cid,'SELECT version,sha256 FROM gf_lab.schema_migration ORDER BY version;')=='\n'.join(f'{i}|{h}' for i,h in enumerate(hashes,1)),'historial distinto')
        print('PASS E1 fresh migraciones 001-006',flush=True)
        limits=json.loads(docker('inspect','--format','{{json .HostConfig}}',cid));require(limits['Memory']==2147483648 and limits['NanoCpus']==2000000000,'recursos distintos')
        info={'kind':'host','container_cpus':2,'container_memory_bytes':limits['Memory'],'host_logical_cpu':os.cpu_count(),'platform':platform.platform(),'image_id':docker('inspect','--format','{{.Image}}',cid),'docker_version':docker('version','--format','{{.Server.Version}}')}
        with raw.open('a',encoding='utf8') as f:f.write(json.dumps(info)+'\n')
        with tempfile.TemporaryDirectory(prefix='grantflow-e1-') as tmp:
            env=dict(os.environ,GF_E1_PORT=str(port),GF_E1_CONTAINER=cid,GF_E1_WORKSPACE=str(uuid.uuid4()),GF_E1_RAW=str(raw))
            for role,var in [('gf_lab_reader','GF_POSTGRES_READER_PASSWORD_FILE'),('gf_lab_writer','GF_POSTGRES_WRITER_PASSWORD_FILE')]:
                p=Path(tmp)/role
                with os.fdopen(os.open(p,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'w') as f:f.write(lab.PASSWORDS[role])
                env[var]=str(p)
            result=subprocess.run(['node','tests/performance-lab.mjs'],cwd=ROOT/'off-chain/persistence-postgres',env=env,timeout=900)
            require(result.returncode==0,'medición Node falló')
    finally:
        if cid and re.fullmatch('[0-9a-f]{64}',cid):
            require(docker('inspect','--format','{{index .Config.Labels "grantflow.acceptance"}}',cid)==d5.NAME,'no retirar contenedor ajeno');docker('rm','-f',cid)
            require(subprocess.run(['docker','container','inspect',cid],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL).returncode!=0,'contenedor persiste')
        if volume:
            require(docker('volume','inspect','--format','{{index .Labels "grantflow.acceptance"}}',d5.VOLUME)==d5.NAME,'no retirar volumen ajeno');docker('volume','rm',d5.VOLUME)
            require(subprocess.run(['docker','volume','inspect',d5.VOLUME],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL).returncode!=0,'volumen persiste')
        if cid and volume:print('PASS E1 contenedor y volumen descartados',flush=True)
    print('PASS E1 baseline experimental',flush=True)
if __name__=='__main__':
    try:
        require(len(sys.argv)==2,'falta archivo de muestras');raw=Path(sys.argv[1]).resolve();require(raw.parent==ROOT/'spec/acceptance/runs' and re.fullmatch(r'GF-CORE-08E1-baseline-\d{8}T\d{6}Z-samples\.jsonl',raw.name) and raw.is_file() and raw.stat().st_size==0,'ruta de muestras inválida');main(raw)
    except Exception as e:
        print('FAIL E1: '+(str(e) if isinstance(e,RuntimeError) else type(e).__name__),flush=True);sys.exit(1)
