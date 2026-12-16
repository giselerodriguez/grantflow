#!/usr/bin/env python3
"""CORE-12B.3: línea base aislada, sin migraciones ni cambios en el producto.
Ejecutar un modo por vez; no ejecuta ninguna campaña funcional histórica.
"""
import argparse
import concurrent.futures
import importlib.util
import json
import os
from pathlib import Path
import platform
import re
import secrets
import select
import subprocess
import sys
import time
import uuid
sys.dont_write_bytecode=True
spec=importlib.util.spec_from_file_location('telemetry_fixture',Path(__file__).with_name('test-financial-telemetry.py'))
t=importlib.util.module_from_spec(spec);spec.loader.exec_module(t)
r,i,g,f,b,cap,sql,require,ROOT=t.r,t.i,t.g,t.f,t.b,t.cap,t.sql,t.require,t.ROOT
TABLES=('project','agreement','commitment','need','need_limit','consent','version_evidence','transition','receipt','operational_receipt','scope_grant','institutional_admin_event')

def emit(tag,value): print(tag+' '+json.dumps(value,ensure_ascii=False,separators=(',',':')),flush=True)

def settings():
    values=json.loads(sql("""SELECT jsonb_object_agg(name,setting) FROM pg_settings WHERE name IN ('server_version','shared_buffers','work_mem','effective_cache_size','max_connections','max_worker_processes','max_parallel_workers','jit','fsync','synchronous_commit','full_page_writes','autovacuum','track_io_timing','pg_stat_statements.track','pg_stat_statements.track_utility','pg_stat_statements.track_planning','pg_stat_statements.max');"""))
    require(values['pg_stat_statements.track']=='all' and values['pg_stat_statements.track_utility']=='off','estadísticas anidadas no habilitadas')
    mem=re.search(r'^MemTotal:\s+(\d+) kB',Path('/proc/meminfo').read_text(),re.M)
    inspect=cap.run(['docker','inspect','--format','{{.HostConfig.NanoCpus}}|{{.HostConfig.Memory}}|{{.HostConfig.CpuQuota}}|{{.HostConfig.CpuPeriod}}',cap.NAME]);require(inspect.returncode==0,'límites contenedor')
    emit('GF_BASELINE_ENV',dict(architecture=platform.machine(),os=platform.system(),cpuLogical=os.cpu_count(),cpuAffinity=len(os.sched_getaffinity(0)) if hasattr(os,'sched_getaffinity') else None,memKiB=int(mem.group(1)) if mem else None,dockerLimits=inspect.stdout.strip(),image=cap.IMAGE,pg=values))

def storage():
    names=','.join(b.literal(k) for k in TABLES)
    rows=json.loads(sql("SELECT jsonb_object_agg(relname,jsonb_build_object('heapBytes',pg_relation_size(relid),'indexBytes',pg_indexes_size(relid),'totalBytes',pg_total_relation_size(relid),'liveEstimate',n_live_tup,'deadEstimate',n_dead_tup,'inserts',n_tup_ins,'updates',n_tup_upd,'hotUpdates',n_tup_hot_upd,'vacuum',vacuum_count,'autovacuum',autovacuum_count)) FROM pg_stat_user_tables WHERE schemaname='gf_fin' AND relname IN ("+names+");"))
    for table in TABLES:rows[table]['exactRows']=int(sql('SELECT count(*) FROM gf_fin.'+table+';'))
    return dict(tables=rows,walLsn=sql('SELECT pg_current_wal_insert_lsn();'),deadlocks=int(sql('SELECT deadlocks FROM pg_stat_database WHERE datname=current_database();')))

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
      WHEN 'consent' THEN EXECUTE 'EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) SELECT * FROM gf_fin.consent WHERE workspace_id=''W'' AND project_id=$1 AND evidence_id=''cons-order-0-auth''' INTO p USING j;
      WHEN 'pending' THEN EXECUTE 'EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) SELECT evidence_id FROM gf_fin.consent WHERE workspace_id=''W'' AND project_id=$1 AND used_at IS NULL AND retired_reason IS NULL AND valid_until<=gf_fin.now_ms() ORDER BY valid_until,evidence_id LIMIT 256' INTO p USING j;
      WHEN 'other_scope' THEN EXECUTE 'EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) SELECT * FROM gf_fin.project WHERE workspace_id=''W2'' AND project_id=$1' INTO p USING j;
      ELSE RAISE EXCEPTION 'fixed_plan_kind';END CASE;
      RETURN p;
    END $$;
    REVOKE ALL ON FUNCTION gf_bench.fixed_plan(text,text) FROM PUBLIC;
    GRANT USAGE ON SCHEMA gf_bench TO {g.READER}; GRANT EXECUTE ON FUNCTION gf_bench.fixed_plan(text,text) TO {g.READER}; RESET ROLE;""")
    try:
        cases=[(g.PROJECT,'other_scope',0)]
        if mode=='planning':cases += [('BENCH-PLAN-'+str(n),k,1) for n in (16,128,512) for k in ('project','need','need_limit')]
        elif mode=='settlement':cases += [('BENCH-SETTLE-'+str(n),k,0 if k=='pending' else 1) for n in (1,16) for k in ('project','need_limit','consent','pending')]
        elif mode=='http':cases += [('BENCH-HTTP',k,1) for k in ('project','need','need_limit')]
        for phase in ('as-loaded','after-analyze'):
            if phase=='after-analyze':sql('ANALYZE gf_fin.project; ANALYZE gf_fin.need; ANALYZE gf_fin.need_limit; ANALYZE gf_fin.consent;')
            for project,kind,expected in cases:
                plan=g.scoped('reader','SELECT gf_bench.fixed_plan('+b.literal(project)+','+b.literal(kind)+');',role=g.READER)
                require(plan[0]['Plan']['Actual Rows']==expected,'plan y RLS '+kind)
                emit('GF_BASELINE_PLAN',dict(phase=phase,project=project,kind=kind,scope='runtime RLS, sonda representativa; no plan de todo el procedimiento',plan=plan))
    finally:sql('DROP SCHEMA gf_bench CASCADE;')

def locks():
    # Dos transacciones reales de retiro (lotes vacíos) con el mismo principal.
    # Distinto workspace / mismo proyecto nominal: deben progresar en paralelo.
    # Mismo workspace y proyecto: el segundo debe esperar el lock del primero.
    epoch=sql('SELECT session_epoch FROM gf_fin.institutional_principal WHERE principal_id='+b.literal(g.principal('executor'))+';')
    require(re.fullmatch(r'[1-9][0-9]*',epoch) is not None,'generación')
    def expr(w):
        payload=dict(workspaceId=w,projectId=g.PROJECT,executorId='executor')
        return 'gf_fin.execute_operational('+','.join((b.literal(w),b.literal(str(uuid.uuid4()))+'::uuid',"'expireConsents'",b.jsonarg(payload)))+')'
    def lock_epoch():return 'gf_fin.lock_session_epoch('+b.literal(epoch)+')'
    def run(w,app):
        start=time.monotonic();res=cap.run(i.psql_cmd(g.WRITER),g.scoped_stmt('executor',f"SET LOCAL lock_timeout='10000ms'; SELECT {lock_epoch()}; SELECT {expr(w)};",w=w,app=app),timeout=15)
        require(res.returncode==0,'worker de contención SQL');result=json.loads(res.stdout.strip().splitlines()[-1]);require(result['status']=='ExpiredBatch' and result['expired']==0,'retiro de prueba');return (time.monotonic()-start)*1000
    held=subprocess.Popen(i.psql_cmd(g.WRITER),stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,bufsize=1)
    pool=concurrent.futures.ThreadPoolExecutor(max_workers=1)
    try:
        begin=g.scoped_stmt('executor','DO $$ BEGIN PERFORM '+lock_epoch()+'; PERFORM '+expr('W')+'; END $$;',w='W',app='gf-bench-holder').rsplit('COMMIT;',1)[0]
        held.stdin.write(begin+"\nSELECT 'HELD';\n");held.stdin.flush()
        require(bool(select.select([held.stdout],[],[],10)[0]) and held.stdout.readline().strip()=='HELD','no llegó al lock')
        independent=pool.submit(run,'W2','gf-bench-independent');independent_ms=independent.result(timeout=12)
        require(held.poll() is None,'holder finalizó antes de independiente')
        start=time.monotonic();same=pool.submit(run,'W','gf-bench-same');observed=None
        for _ in range(60):
            require(not same.done(),'mismo proyecto no bloqueado')
            raw=sql("SELECT coalesce(jsonb_agg(jsonb_build_object('waitType',wait_event_type,'waitEvent',wait_event,'blockers',cardinality(pg_blocking_pids(pid)))),'[]'::jsonb) FROM pg_stat_activity WHERE application_name='gf-bench-same' AND cardinality(pg_blocking_pids(pid))>0;")
            rows=json.loads(raw)
            if rows:observed=rows;break
            time.sleep(.05)
        require(observed is not None,'no se observó bloqueador')
        observation_ms=(time.monotonic()-start)*1000
        held.stdin.write('COMMIT;\n');held.stdin.flush();held.stdin.close();held.wait(timeout=10);require(held.returncode==0,'holder commit')
        same_ms=same.result(timeout=12)
        emit('GF_BASELINE_LOCK',dict(independentMs=independent_ms,sameProjectMs=same_ms,observationMs=observation_ms,blocking=observed,samePrincipal=True,scope='psql + docker; espera controlada, no percentil ni throughput'))
    finally:
        if not held.stdin.closed:held.stdin.close()
        if held.poll() is None:
            try:held.wait(timeout=5)
            except subprocess.TimeoutExpired:held.kill();held.wait()
        held.stdout.close();held.stderr.close();pool.shutdown(wait=True,cancel_futures=True)
    print('PASS 12B.3 BASELINE locks; causalidad de contención, no aceptación productiva',flush=True)

def main():
    parser=argparse.ArgumentParser();parser.add_argument('mode',choices=('http','planning','settlement','locks'));args=parser.parse_args()
    # No se aceptan DSN, URLs, puertos ni credenciales del entorno del usuario.
    with f.isolated(perf=True,runtime=True):
        for n in range(5,22):sql(next((ROOT/'infra/financial-postgres').glob(f'{n:03d}_*.sql')).read_text())
        r.setup_server();settings();before=storage();emit('GF_BASELINE_STORAGE_BEFORE',before)
        if args.mode=='locks':locks()
        else:
            passwords={k:secrets.token_hex(32) for k in ('reader','writer','admin')}
            for k,role in [('reader',g.READER),('writer',g.WRITER),('admin',i.ADMIN)]:sql('ALTER ROLE '+role+' PASSWORD '+b.literal(passwords[k])+';')
            port=cap.run(['docker','port',cap.NAME,'5432/tcp']);require(port.returncode==0 and re.fullmatch(r'127\.0\.0\.1:[0-9]+',port.stdout.strip()) is not None,'puerto no loopback')
            data=json.dumps(dict(mode=args.mode,container=cap.NAME,port=int(port.stdout.strip().split(':')[-1]),database=cap.DB,passwords=passwords,reader=g.READER,writer=g.WRITER,admin=i.ADMIN))
            # stdout del orquestador contiene sólo etiquetas y métricas sintéticas.
            # El stderr se recoge en memoria y se publica exclusivamente un diagnóstico cerrado.
            proc=subprocess.run(['node','off-chain/persistence-postgres/benchmarks/gf12b3-baseline-runtime.mjs'],input=data,text=True,cwd=ROOT,stderr=subprocess.PIPE,timeout=1200)
            if proc.returncode!=0:
                reason=re.search(r'FAIL BASELINE [A-Za-z0-9-]+ (?:assertion|runtime)(?: client phase [A-Za-z-]+ (?:assertion|runtime))?',proc.stderr)
                require(False,'orquestador falló: '+(reason.group(0) if reason else 'diagnóstico cerrado; revisar código de prueba'))
        after=storage();after['walBytesDelta']=int(sql('SELECT pg_wal_lsn_diff('+b.literal(after['walLsn'])+','+b.literal(before['walLsn'])+')::bigint;'));after['deadlocksDelta']=after['deadlocks']-before['deadlocks'];emit('GF_BASELINE_STORAGE_AFTER',after)
        if args.mode!='locks':plan_samples(args.mode)
    print('PASS 12B.3 BASELINE '+args.mode+' completo; resultados experimentales, no SLO productivo',flush=True)
if __name__=='__main__':main()
