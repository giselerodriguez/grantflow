#!/usr/bin/env python3
"""CORE-12B.3, comparación integrada cerrada. Nunca acepta DSN externo."""
import argparse
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import sys
sys.dont_write_bytecode=True
spec=importlib.util.spec_from_file_location('expanded',Path(__file__).with_name('benchmark-financial-expanded.py'))
e=importlib.util.module_from_spec(spec);spec.loader.exec_module(e)
f,r,i,g,b,cap,sql,require,ROOT=e.f,e.r,e.i,e.g,e.b,e.cap,e.sql,e.require,e.ROOT
emit=e.emit
DIRECTORY=ROOT/'infra/financial-postgres'

def migrations(variant):
    require(variant in ('control','final'),'variante')
    last=23 if variant=='final' else 21
    paths=[]
    for n in range(1,last+1):
        found=list(DIRECTORY.glob(f'{n:03d}_*.sql'));require(len(found)==1,'migración ausente o ambigua '+str(n));paths.append(found[0])
    return paths

def expected_bodies(paths):
    # Comprobar cuerpos efectivamente instalados, no sólo que los archivos existen.
    names=('partition_selection','expire_consents_detail','partition_registered_descriptor')
    bodies={}
    for p in paths:
        for name in names:
            pat=r'CREATE (?:OR REPLACE )?FUNCTION gf_fin\.'+name+r'\(p?m?\s+jsonb\).*?AS \$\$(.*?)\$\$;'
            for match in re.finditer(pat,p.read_text(),re.S):bodies[name]=hashlib.sha256(match.group(1).encode()).hexdigest()
    require(set(bodies)==set(names if len(paths)==23 else names[:2]),'inventario cuerpos de control')
    return bodies

def catalog(paths):
    expected=expected_bodies(paths)
    rows=json.loads(sql("""SELECT coalesce(jsonb_object_agg(proname,encode(sha256(convert_to(prosrc,'UTF8')),'hex')),'{}'::jsonb) FROM pg_proc WHERE pronamespace='gf_fin'::regnamespace AND proname IN ('partition_selection','expire_consents_detail','partition_registered_descriptor');"""))
    require(rows==expected,'cuerpos 022/023 diferentes')
    protected=set(r.SCOPED)|set(r.PRIVATE)|{'operational_receipt'}
    actual=set(sql("SELECT relname FROM pg_class WHERE relnamespace='gf_fin'::regnamespace AND relrowsecurity AND relforcerowsecurity ORDER BY relname;").splitlines())
    require(protected==actual,'inventario FORCE RLS')
    emit('GF_INTEGRATED_CATALOG',dict(migrations=len(paths),functions=rows,forceRls=len(actual)))

def main():
    p=argparse.ArgumentParser();p.add_argument('variant',choices=('control','final'));args=p.parse_args()
    paths=migrations(args.variant)
    with f.isolated(perf=True,runtime=True):
        for path in paths[4:]:sql(path.read_text())
        catalog(paths);r.setup_server();e.settings();before=e.storage();emit('GF_EXPANDED_STORAGE_BEFORE',before)
        passwords={k:secrets.token_hex(32) for k in ('reader','writer','admin')}
        roles={'reader':g.READER,'writer':g.WRITER,'admin':i.ADMIN}
        for k,role in roles.items():sql('ALTER ROLE '+role+' PASSWORD '+b.literal(passwords[k])+';')
        port=cap.run(['docker','port',cap.NAME,'5432/tcp']);require(port.returncode==0 and re.fullmatch(r'127\.0\.0\.1:[0-9]+',port.stdout.strip()) is not None,'puerto no loopback')
        env={**os.environ,'GF_BENCH_FINANCIAL_COMPUTE':'worker' if args.variant=='final' else 'direct','GF_BENCH_FINANCIAL_OBSERVATION':'object'}
        data=json.dumps(dict(mode='integrated',variant=args.variant,container=cap.NAME,port=int(port.stdout.strip().split(':')[-1]),database=cap.DB,passwords=passwords,**roles))
        proc=subprocess.run(['node','off-chain/persistence-postgres/benchmarks/gf12b3-expanded-runtime.mjs'],input=data,text=True,cwd=ROOT,stderr=subprocess.PIPE,timeout=1200,env=env)
        if proc.returncode:
            reason=re.search(r'FAIL EXPANDED [A-Za-z0-9-]+ (?:assertion|runtime)(?: client phase [A-Za-z-]+ (?:assertion|runtime))?',proc.stderr)
            require(False,'orquestador integrado falló: '+(reason.group(0) if reason else 'diagnóstico cerrado'))
        # No incluir las sondas EXPLAIN/locks en la estadística de las fases HTTP.
        after=e.storage();after['walBytesDelta']=int(sql('SELECT pg_wal_lsn_diff('+b.literal(after['walLsn'])+','+b.literal(before['walLsn'])+')::bigint;'));after['deadlocksDelta']=after['deadlocks']-before['deadlocks'];require(after['deadlocksDelta']==0,'deadlock observado');emit('GF_EXPANDED_STORAGE_AFTER',after)
        e.plan_samples('integrated')
        if args.variant=='final':
            e.baseline.locks()
            catalog(paths)
            require(sql('SELECT deadlocks FROM pg_stat_database WHERE datname=current_database();')==str(before['deadlocks']),'deadlock en sonda')
    print('PASS 12B.3 INTEGRATED '+args.variant+'; evaluación experimental, no SLO productivo',flush=True)
if __name__=='__main__':main()
