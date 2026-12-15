#!/usr/bin/env python3
"""GF-CORE-08F3: aceptación integral local, sin reejecución."""
import hashlib,json,os,re,subprocess,sys
from pathlib import Path
from datetime import datetime,timezone
ROOT=Path(__file__).resolve().parents[3];os.chdir(ROOT)
INC='GF-CORE-08F3';RUNS=Path('spec/acceptance/runs');MANIFEST=Path('spec')/(INC+'-manifest.json');BASE=RUNS/'GF-CORE-08F2-local-summary.json'
TESTS={'transport':2,'browser':1,'admission':2,'load':1}
def sha(b):return hashlib.sha256(b).hexdigest()
def digest(p):return sha(Path(p).read_bytes())
def git(*args):return subprocess.check_output(['git',*args])
def paths(b):return {p for p in b.decode().split('\0') if p}
def require(ok,msg):
    if not ok:raise RuntimeError(msg)
def verify(expected):
    require(digest(MANIFEST)==expected,'manifiesto distinto');m=json.loads(MANIFEST.read_text());require(m['increment']==INC,'incremento distinto')
    require(git('rev-parse','HEAD').decode().strip()==m['base_commit'],'HEAD distinto de F2');require(not git('diff','--cached','--name-only'),'index no vacío')
    require(digest(BASE)==m['base_summary_sha256'],'resumen F2 distinto');prev=json.loads(BASE.read_text());require(prev['status']=='INSTITUTIONAL_VUE_ADAPTER_VALIDATED' and prev['cumulative_distinct_tests_accredited']==545,'F2 no cerrado')
    before=m['replaced_files_before_sha256'];after=m['replaced_files_after_sha256'];require(set(before)==set(after),'reemplazos distintos')
    for p,h in m['base_files_sha256'].items():
        if p in before:require(h==before[p] and sha(git('show','HEAD:'+p))==h,'base reemplazada distinta: '+p)
        else:require(digest(p)==h,'base distinta: '+p)
    print('PASS base_files_sha256:',len(m['base_files_sha256']),flush=True)
    for group in ('base_manifests_sha256','new_files_sha256','replaced_files_after_sha256','recent_summary_sha256'):
        for p,h in m[group].items():require(digest(p)==h,'huella distinta: '+p)
        print(f'PASS {group}: {len(m[group])}',flush=True)
    require(digest('README.md')==m['restored_readme_sha256'],'README distinto')
    require(digest('off-chain/persistence-postgres/pnpm-lock.yaml')==m['base_lockfile_sha256'] and digest('off-chain/frontend-vue/pnpm-lock.yaml')==m['base_vue_lockfile_sha256'],'lockfiles distintos')
    seen=set()
    for p in m['verify_logs_from_summaries']:
        for v in json.loads(Path(p).read_text())['logs'].values():require(digest(v['path'])==v['sha256'],'evidencia distinta: '+v['path']);seen.add(v['path'])
    print('PASS evidencias históricas verificadas:',len(seen),'archivos distintos',flush=True)
    new=set(m['new_files_sha256'])|{str(MANIFEST)};untracked=paths(git('ls-files','--others','--exclude-standard','-z'));tracked=paths(git('diff','--name-only','-z'))
    logs={p for p in untracked if re.fullmatch(rf'spec/acceptance/runs/{INC}-(?:transport|browser|admission|load)-\d{{8}}T\d{{6}}Z(?:\.txt|-samples\.jsonl)',p)}
    require(tracked==set(after) and untracked==new|logs,'inventario inesperado: '+str(sorted((tracked^set(after))|(untracked^(new|logs)))))
    for v in m['fix01']['preserved_evidence'].values():require(v['path'] in logs and digest(v['path'])==v['sha256'],'evidencia F3 original distinta: '+v['path'])
    print('PASS F3 FIX01 evidencias originales preservadas:',len(m['fix01']['preserved_evidence']),flush=True)
    for v in m['fix02']['preserved_evidence'].values():require(v['path'] in logs and digest(v['path'])==v['sha256'],'evidencia FIX01 distinta: '+v['path'])
    print('PASS F3 FIX02 evidencias FIX01 preservadas:',len(m['fix02']['preserved_evidence']),flush=True)
    print('PASS integridad '+INC,flush=True);return m,new|set(after),logs

def run(expected,name):
    verify(expected);require(name in TESTS,'batería desconocida');stamp=datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ');log=RUNS/f'{INC}-{name}-{stamp}.txt'
    raw=RUNS/f'{INC}-{name}-{stamp}-samples.jsonl' if name=='load' else None
    env=dict(os.environ)
    if raw:
        with raw.open('xb'):pass
        env['GF_F3_RAW']=str(raw.resolve())
    if name=='transport':commands=[(['node','--test','--test-concurrency=1','--test-reporter=spec','tests/f3-tls.test.mjs','tests/f3-load-client.test.mjs'],ROOT/'off-chain/institutional-http')]
    elif name=='admission':commands=[(['node','--test','--test-concurrency=1','--test-reporter=spec','tests/f3-admission.test.mjs'],ROOT/'off-chain/institutional-http')]
    else:commands=[([sys.executable,'-u','infra/identity/run-keycloak-f3.py',name],ROOT)]
    with log.open('xb') as f:
        def emit(line):f.write(line);f.flush();sys.stdout.buffer.write(line);sys.stdout.buffer.flush()
        rc=0
        for args,cwd in commands:
            try:
                proc=subprocess.Popen(args,cwd=cwd,env=env,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
                for line in iter(proc.stdout.readline,b''):emit(line)
                rc=proc.wait()
            except OSError as e:emit((str(e)+'\n').encode());rc=1
            if rc:break
        emit(f'EXIT_CODE={rc}\n'.encode())
    print('LOG='+str(log));print('LOG_SHA256='+digest(log))
    if raw:print('SAMPLES='+str(raw));print('SAMPLES_SHA256='+digest(raw))
    return rc

def check_raw(raw,log):
    import math
    records=[json.loads(l) for l in Path(raw).read_text().splitlines()];require(len(records)==10,'muestras incompletas');require(records[0]['kind']=='environment' and records[-1]=={'kind':'final','cases':8,'light':800,'heavy':4},'frontera de campaña distinta')
    env=records[0];require(env['pool_max']==8 and env['worker_slots']==1 and env.get('admission_limits')=={'light':8,'page':4,'heavy':1} and env['archive_bytes']==16663927 and env['offered_per_second']==50,'perfil experimental distinto')
    expectations={'head_control':('head',None),'head_restore':('head','restoreArchive'),'list_control':('list',None),'list_restore':('list','restoreArchive'),'inspect_control':('inspect',None),'inspect_import':('inspect','import'),'receipt_control':('receipt',None),'receipt_append':('receipt','apply')}
    cases=records[1:-1];require([r['name'] for r in cases]==list(expectations),'orden/casos distintos');logged=[json.loads(l[8:]) for l in Path(log).read_text().splitlines() if l.startswith('F3_CASE ')];require(len(logged)==8,'casos del log distintos')
    results={}
    for r,l in zip(cases,logged):
        name=r['name'];action,heavy=expectations[name];require(r['kind']=='case' and r['interval_ms']==20,'caso inválido');samples=r['samples'];require(len(samples)==100 and all(s['status']==200 and s['bytes']>0 and all(math.isfinite(s[k]) and s[k]>=0 for k in ('totalMs','arrivalMs','delayMs')) for s in samples),'muestras HTTP inválidas '+name)
        v=sorted(s['arrivalMs'] for s in samples);dist={'n':100,'min':v[0],'p50':v[49],'p95':v[94],'p99':v[98],'max':v[-1]};require(r['arrival']==dist,'percentil distinto '+name);require(dist['p95']<=250 and dist['p99']<=500,'objetivo de latencia '+name)
        require(0<r['rss_sampled_max']<=1536*1024*1024,'presupuesto RSS '+name)
        light=[m for m in r['metrics'] if m['action']==action];require(len(light)==100 and all(m['queries']==5 for m in light),'fan-out liviano '+name)
        require(len(r['metrics'])==100+bool(heavy),'inventario SQL '+name)
        if heavy:
            h=r['heavy'];require(h['status']==200,'operación pesada '+name);require([m['queries'] for m in r['metrics'] if m['action']==heavy]==[{'restoreArchive':6,'import':21,'apply':19}[heavy]],'fan-out pesado '+name)
            if heavy=='restoreArchive':require(h['digestMatches'] is True and h['bytesShaMatches'] is True and h['bytes']==16663927,'archivo distinto '+name)
            else:require(h['applied'] is True,'efecto pesado distinto '+name)
        else:require(r['heavy'] is None,'control con carga pesada '+name)
        require(l=={'name':name,'arrival':dist,'heavy':r['heavy'],'rss_sampled_max':r['rss_sampled_max'],'queries':[m['queries'] for m in light]},'log y muestras difieren '+name)
        results[name]={'arrival_ms':dist,'rss_sampled_max_bytes':r['rss_sampled_max'],'light_queries':5,'heavy':heavy,'heavy_queries':None if not heavy else {'restoreArchive':6,'import':21,'apply':19}[heavy],'heavy_http':r['heavy'],'event_loop_ms':r['event_loop_ms']}
    print('PASS F3 800 muestras, 4 operaciones pesadas, percentiles y fan-out recalculados',flush=True)
    return {'environment':env,'cases':results,'samples':800,'heavy_samples':4,'percentiles_recomputed':True,'p95_limit_ms':250,'p99_limit_ms':500,'rss_budget_bytes':1536*1024*1024,'public_http_measured':False,'production_sla_validated':False}

def accept(expected,delta,*hashes):
    m,changed,logpaths=verify(expected);require(re.fullmatch('[a-f0-9]{64}',delta),'delta sha inválido');require(len(hashes)==5,'faltan huellas de logs/muestras')
    require(list(hashes[:2])==[m['fix01']['preserved_successful_evidence'][k]['sha256'] for k in ('transport','browser')],'evidencia previa distinta')
    require(hashes[2]==m['fix02']['preserved_successful_admission']['sha256'],'evidencia admisión FIX01 distinta')
    results={};evidence={}
    markers={'transport':['PASS F3 TLS confianza explícita y cookies Secure'],'browser':['PASS F3 OIDC navegador real e aislamiento','PASS F3 IndexedDB real entre pestañas y respuesta perdida tras COMMIT','PASS F3 arranque reproducible, reinicio de proceso y reconciliación sin segunda escritura','PASS F3 frontera HTTP loopback y sesión','PASS F3 revocación vigente y logout real','PASS F3 fixtures SQL eliminados y ausencia verificada','PASS F3 integración real + PostgreSQL','PASS F3 contenedor OIDC descartado'],'admission':['PASS F3 FIX01 admisión page=4, light=8, heavy=1, cola=0'],'load':['PASS F3 saturación HTTP real sin bloquear head','PASS F3 append evento nuevo antes de escritura','PASS F3 efectos durables finales: 4 escenarios, 5 acuses y append 2048','PASS F3 HTTP 800 solicitudes y 4 operaciones pesadas, fan-out y presupuesto','PASS F3 fixtures SQL eliminados y ausencia verificada','PASS F3 integración real + PostgreSQL','PASS F3 contenedor OIDC descartado']}
    for (suite,n),expected_hash in zip(TESTS.items(),hashes[:4]):
        candidates=[p for p in logpaths if Path(p).name.startswith(INC+'-'+suite+'-') and p.endswith('.txt') and digest(p)==expected_hash];require(len(candidates)==1,'log no identificado: '+suite);p=candidates[0];lines=Path(p).read_text().splitlines()
        require(lines and lines[-1]=='EXIT_CODE=0' and lines.count('EXIT_CODE=0')==1,'log no exitoso: '+suite)
        for marker in (f'ℹ tests {n}',f'ℹ pass {n}','ℹ fail 0','ℹ cancelled 0','ℹ skipped 0','ℹ todo 0',*markers[suite]):require(lines.count(marker)==1,suite+': '+marker)
        require(sum(x.startswith('✔ ') for x in lines)==n,'resultados distintos: '+suite)
        results[suite]={'pass':n,'fail':0,'validated':True};evidence[suite]={'path':p,'sha256':expected_hash,'exit_code':0};print('PASS '+suite+': '+str(n),flush=True)
    raw=evidence['load']['path'].removesuffix('.txt')+'-samples.jsonl';require(raw in logpaths and digest(raw)==hashes[4],'muestras no coinciden');performance=check_raw(raw,evidence['load']['path']);evidence['samples']={'path':raw,'sha256':hashes[4],'kind':'raw_measurements'}
    for p in sorted(logpaths-{v['path'] for v in evidence.values()}):
        if p.endswith('.jsonl'):evidence['attempt:'+Path(p).name]={'path':p,'sha256':digest(p),'kind':'raw_measurements_attempt'};continue
        lines=Path(p).read_text().splitlines();require(lines and re.fullmatch('EXIT_CODE=\\d+',lines[-1]),'log incompleto: '+p);evidence['attempt:'+Path(p).name]={'path':p,'sha256':digest(p),'exit_code':int(lines[-1].split('=')[1])}
    report={'increment':INC,'status':'INSTITUTIONAL_LAB_INTEGRATION_VALIDATED','base_commit':m['base_commit'],'base_summary_sha256':m['base_summary_sha256'],'manifest_sha256':expected,'delta_sha256':delta,'accepted_at_utc':datetime.now(timezone.utc).isoformat(),'new_files_sha256':m['new_files_sha256'],'replaced_files_after_sha256':m['replaced_files_after_sha256'],'logs':evidence,'test_results':results,'previous_distinct_tests_accredited':545,'new_node_tests':6,'new_unit_tests':4,'new_postgres_integration_tests':2,'regression_tests_reexecuted':0,'total_local_tests_executed':6,'cumulative_distinct_tests_accredited':551,'cumulative_sql_control_groups_accredited':25,'full_08d_completed':True,'full_08e_completed':True,'full_08f_completed':True,'performance_http_lab':performance,'fix01':m['fix01'],'fix02':m['fix02'],'current_state':{'real_oidc_local_lab':True,'http_authorization_local_lab':True,'vue_both_profiles_built':True,'institutional_adapter_real_http_sql_validated':True,'browser_indexeddb_real_validated':True,'browser_recovery_after_restart_validated':True,'tls_loopback_transport_validated':True,'real_oidc_over_https_integrated_validated':False,'http_mixed_load_lab_measured':True,'hypothetical_only':True,'effective_financial_authorization':False,'financial_execution':False,'public_http_measured':False,'production_ready':False,'pending':['external TLS and identity deployment, host isolation and session policy','public latency and memory budget under representative load','larger multiworkspace SQL cardinality','storage loss and failover','common semantic conformance','SP-PostgreSQL financial','SP-Cardano','multitechnology integration and comparison']},'next_increment':'GF-CORE-09'}
    summary=RUNS/(INC+'-local-summary.json');require(not summary.exists(),'resumen existente');checks={p:digest(p) for p in changed|logpaths}
    with summary.open('x') as f:f.write(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    checks[str(summary)]=digest(summary)
    subprocess.run(['git','add','--',*sorted(checks)],check=True);require(paths(git('diff','--cached','--name-only','-z'))==set(checks),'staging inesperado')
    for p,h in checks.items():require(digest(p)==h and sha(git('show',':'+p))==h,'staging distinto: '+p)
    subprocess.run(['git','diff','--cached','--check'],check=True);print('PASS CORE-08F completo en laboratorio institucional');print('PASS staging exacto:',len(checks));print('SHA-256 resumen:',digest(summary));print('Pruebas distintas acreditadas: 551');print('NEXT_INCREMENT=GF-CORE-09')
if __name__=='__main__':
    try:
        if len(sys.argv)==3 and sys.argv[1]=='verify':verify(sys.argv[2]);rc=0
        elif len(sys.argv)==4 and sys.argv[1]=='run':sys.exit(run(sys.argv[2],sys.argv[3]))
        elif len(sys.argv)==9 and sys.argv[1]=='accept':accept(*sys.argv[2:]);rc=0
        else:raise RuntimeError('uso: verify <sha> | run <sha> <batería> | accept <sha> <delta sha> <transport> <browser> <admission> <load> <samples>')
        print('EXIT_CODE=0');sys.exit(rc)
    except Exception as e:print('FAIL: '+str(e),file=sys.stderr);print('EXIT_CODE=1');sys.exit(1)
