#!/usr/bin/env python3
"""Ampliación de la línea base 12B.3. Sólo entorno descartable y modos cerrados."""
import argparse
import importlib.util
import json
from pathlib import Path
import re
import secrets
import subprocess
import sys
sys.dont_write_bytecode=True
spec=importlib.util.spec_from_file_location('baseline',Path(__file__).with_name('benchmark-financial-baseline.py'))
baseline=importlib.util.module_from_spec(spec);spec.loader.exec_module(baseline)
f,r,i,g,b,cap,sql,require,ROOT=baseline.f,baseline.r,baseline.i,baseline.g,baseline.b,baseline.cap,baseline.sql,baseline.require,baseline.ROOT
emit,settings,storage=baseline.emit,baseline.settings,baseline.storage
# Tabla de manifiestos añadidas al inventario de la extensión.
baseline.TABLES=baseline.TABLES+('partition_plan',)
def plan_samples(mode):
    # Sonda desechable y cerrada, sólo una vez finalizada la medición. El owner
    # está sujeto a FORCE RLS y session_user sigue siendo el runtime lector.
    # No es API de producción ni ejecuta SQL suministrado por el cliente.
    sql(f"""CREATE SCHEMA gf_bench AUTHORIZATION gf_fin_owner;
    SET ROLE gf_fin_owner;
    CREATE FUNCTION gf_bench.fixed_plan(j text,k text) RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
    DECLARE p json;
    BEGIN
      CASE k
      WHEN 'need' THEN EXECUTE 'EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) SELECT * FROM gf_fin.need WHERE workspace_id=''W'' AND project_id=$1 AND need_id=''N000''' INTO p USING j;
      WHEN 'need_limit' THEN EXECUTE 'EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) SELECT * FROM gf_fin.need_limit WHERE workspace_id=''W'' AND project_id=$1 AND agreement_id=''A'' AND need_id=''N000''' INTO p USING j;
      WHEN 'project' THEN EXECUTE 'EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) SELECT * FROM gf_fin.project WHERE workspace_id=''W'' AND project_id=$1' INTO p USING j;
      WHEN 'consent' THEN EXECUTE 'EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) SELECT * FROM gf_fin.consent WHERE workspace_id=''W'' AND project_id=$1 AND evidence_id=''cons-history-0-auth''' INTO p USING j;
      WHEN 'pending' THEN EXECUTE 'EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) SELECT evidence_id FROM gf_fin.consent WHERE workspace_id=''W'' AND project_id=$1 AND used_at IS NULL AND retired_reason IS NULL AND valid_until<=gf_fin.now_ms() ORDER BY valid_until,evidence_id LIMIT 256' INTO p USING j;
      WHEN 'other_scope' THEN EXECUTE 'EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) SELECT * FROM gf_fin.project WHERE workspace_id=''W2'' AND project_id=$1' INTO p USING j;
      ELSE RAISE EXCEPTION 'fixed_plan_kind';END CASE;
      RETURN p;
    END $$;
    REVOKE ALL ON FUNCTION gf_bench.fixed_plan(text,text) FROM PUBLIC;
    GRANT USAGE ON SCHEMA gf_bench TO {g.READER}; GRANT EXECUTE ON FUNCTION gf_bench.fixed_plan(text,text) TO {g.READER}; RESET ROLE;""")
    try:
        cases=[(g.PROJECT,'other_scope',0)]
        if mode=='dense':cases += [(f'BENCH-DENSE-{n}-{m}',k,1) for n,m in ((64,4),(128,16)) for k in ('project','need','need_limit')]
        elif mode=='partition':cases += [('BENCH-PART-'+str(n),k,1) for n in (64,256) for k in ('project','need','need_limit')]
        elif mode=='integrated':cases += [('BENCH-DENSE-128-16',k,1) for k in ('project','need','need_limit')]+[('BENCH-PART-256',k,1) for k in ('project','need','need_limit')]+[('BENCH-HISTORY',k,0 if k=='pending' else 1) for k in ('project','consent','pending')]
        elif mode=='history':cases += [('BENCH-HISTORY',k,0 if k=='pending' else 1) for k in ('project','consent','pending')]
        for phase in ('as-loaded','after-analyze'):
            if phase=='after-analyze':sql('ANALYZE gf_fin.project; ANALYZE gf_fin.need; ANALYZE gf_fin.need_limit; ANALYZE gf_fin.consent;')
            for project,kind,expected in cases:
                plan=g.scoped('reader','SELECT gf_bench.fixed_plan('+b.literal(project)+','+b.literal(kind)+');',role=g.READER)
                require(plan[0]['Plan']['Actual Rows']==expected,'plan y RLS '+kind)
                emit('GF_BASELINE_PLAN',dict(phase=phase,project=project,kind=kind,scope='runtime RLS, sonda representativa; no plan de todo el procedimiento',plan=plan))
    finally:sql('DROP SCHEMA gf_bench CASCADE;')

def main():
    parser=argparse.ArgumentParser();parser.add_argument('mode',choices=('dense','partition','history'));parser.add_argument('--partition-sql',choices=('baseline','optimized'),default='baseline');args=parser.parse_args()
    if args.partition_sql=='optimized' and args.mode!='partition':parser.error('optimized sólo se admite en partition')
    # No se aceptan DSN, URLs, puertos ni credenciales del entorno del usuario.
    with f.isolated(perf=True,runtime=True):
        for n in range(5,22):sql(next((ROOT/'infra/financial-postgres').glob(f'{n:03d}_*.sql')).read_text())
        if args.partition_sql=='optimized':sql((ROOT/'infra/financial-postgres/022_partition_descriptor_reuse.sql').read_text())
        emit('GF_PARTITION_SQL',dict(variant=args.partition_sql,migrations=22 if args.partition_sql=='optimized' else 21))
        r.setup_server();settings();before=storage();emit('GF_EXPANDED_STORAGE_BEFORE',before)
        passwords={k:secrets.token_hex(32) for k in ('reader','writer','admin')}
        for k,role in [('reader',g.READER),('writer',g.WRITER),('admin',i.ADMIN)]:sql('ALTER ROLE '+role+' PASSWORD '+b.literal(passwords[k])+';')
        port=cap.run(['docker','port',cap.NAME,'5432/tcp']);require(port.returncode==0 and re.fullmatch(r'127\.0\.0\.1:[0-9]+',port.stdout.strip()) is not None,'puerto no loopback')
        data=json.dumps(dict(mode=args.mode,container=cap.NAME,port=int(port.stdout.strip().split(':')[-1]),database=cap.DB,passwords=passwords,reader=g.READER,writer=g.WRITER,admin=i.ADMIN))
        # stdout del orquestador contiene sólo etiquetas y métricas sintéticas.
        # El stderr se recoge en memoria y se publica exclusivamente un diagnóstico cerrado.
        proc=subprocess.run(['node','off-chain/persistence-postgres/benchmarks/gf12b3-expanded-runtime.mjs'],input=data,text=True,cwd=ROOT,stderr=subprocess.PIPE,timeout=1200)
        if proc.returncode!=0:
            reason=re.search(r'FAIL EXPANDED [A-Za-z0-9-]+ (?:assertion|runtime)(?: client phase [A-Za-z-]+ (?:assertion|runtime))?',proc.stderr)
            require(False,'orquestador falló: '+(reason.group(0) if reason else 'diagnóstico cerrado; revisar código de prueba'))
        after=storage();after['walBytesDelta']=int(sql('SELECT pg_wal_lsn_diff('+b.literal(after['walLsn'])+','+b.literal(before['walLsn'])+')::bigint;'));after['deadlocksDelta']=after['deadlocks']-before['deadlocks'];emit('GF_EXPANDED_STORAGE_AFTER',after)
        plan_samples(args.mode)
    print('PASS 12B.3 EXPANDED '+args.mode+' completo; resultados experimentales, no SLO productivo',flush=True)
if __name__=='__main__':main()
