#!/usr/bin/env python3
"""GF-CORE-08F2: ejecución individual, aceptación sin reejecución."""
import hashlib,json,os,re,subprocess,sys
from pathlib import Path
from datetime import datetime,timezone
ROOT=Path(__file__).resolve().parents[3];os.chdir(ROOT)
INC='GF-CORE-08F2';RUNS=Path('spec/acceptance/runs');MANIFEST=Path('spec')/(INC+'-manifest.json');BASE=RUNS/'GF-CORE-08F1-local-summary.json'
TESTS={'client':6,'queries':4,'vue-build':0,'keycloak-postgres':5}
def sha(b):return hashlib.sha256(b).hexdigest()
def digest(p):return sha(Path(p).read_bytes())
def git(*args):return subprocess.check_output(['git',*args])
def paths(b):return {p for p in b.decode().split('\0') if p}
def require(ok,msg):
    if not ok:raise RuntimeError(msg)
def verify(expected):
    require(digest(MANIFEST)==expected,'manifiesto distinto');m=json.loads(MANIFEST.read_text());require(m['increment']==INC,'incremento distinto')
    require(git('rev-parse','HEAD').decode().strip()==m['base_commit'],'HEAD distinto de F1');require(not git('diff','--cached','--name-only'),'index no vacío')
    require(digest(BASE)==m['base_summary_sha256'],'resumen F1 distinto');prev=json.loads(BASE.read_text());require(prev['status']=='INSTITUTIONAL_HTTP_LAB_VALIDATED' and prev['cumulative_distinct_tests_accredited']==533,'F1 no cerrado')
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
    logs={p for p in untracked if re.fullmatch(rf'spec/acceptance/runs/{INC}-(?:client|queries|vue-build|keycloak-postgres)-\d{{8}}T\d{{6}}Z\.txt',p)}
    require(tracked==set(after) and untracked==new|logs,'inventario inesperado: '+str(sorted((tracked^set(after))|(untracked^(new|logs)))))
    print('PASS integridad '+INC,flush=True);return m,new|set(after),logs

def run(expected,name):
    verify(expected);require(name in TESTS,'batería desconocida');stamp=datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ');log=RUNS/f'{INC}-{name}-{stamp}.txt'
    vue=ROOT/'off-chain/frontend-vue'
    if name=='client':commands=[(['node','--experimental-strip-types','--test','--test-reporter=spec','src/api/institutional.test.mjs'],vue)]
    elif name=='queries':commands=[(['node','--test','--test-reporter=spec','tests/f2-queries.test.mjs'],ROOT/'off-chain/institutional-http')]
    elif name=='vue-build':commands=[(['pnpm','run','check'],vue),(['pnpm','run','build'],vue),(['pnpm','exec','vite','build','--mode','institutional'],vue),(['node','--input-type=module','-e',"import {loadBuiltAssets} from './assets.mjs';loadBuiltAssets();loadBuiltAssets('./build/institutional');console.log('PASS F2 compilaciones y activos Vue')"],vue)]
    else:commands=[([sys.executable,'-u','infra/identity/run-keycloak-lab.py','--f2'],ROOT)]
    with log.open('xb') as f:
        def emit(line):f.write(line);f.flush();sys.stdout.buffer.write(line);sys.stdout.buffer.flush()
        rc=0
        for args,cwd in commands:
            try:
                proc=subprocess.Popen(args,cwd=cwd,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
                for line in iter(proc.stdout.readline,b''):emit(line)
                rc=proc.wait()
            except OSError as e:emit((str(e)+'\n').encode());rc=1
            if rc:break
        emit(f'EXIT_CODE={rc}\n'.encode())
    print('LOG='+str(log));print('LOG_SHA256='+digest(log));return rc

def accept(expected,delta,*hashes):
    m,changed,logpaths=verify(expected);require(re.fullmatch('[a-f0-9]{64}',delta),'delta sha inválido');require(len(hashes)==len(TESTS),'faltan huellas de logs')
    results={};evidence={}
    for (suite,n),expected_hash in zip(TESTS.items(),hashes):
        candidates=[p for p in logpaths if Path(p).name.startswith(INC+'-'+suite+'-') and digest(p)==expected_hash];require(len(candidates)==1,'log no identificado: '+suite);p=candidates[0];lines=Path(p).read_text().splitlines()
        require(lines and lines[-1]=='EXIT_CODE=0' and lines.count('EXIT_CODE=0')==1,'log no exitoso: '+suite)
        if n:
            for marker in (f'ℹ tests {n}',f'ℹ pass {n}','ℹ fail 0','ℹ cancelled 0','ℹ skipped 0','ℹ todo 0'):require(lines.count(marker)==1,suite+': '+marker)
            require(sum(x.startswith('✔ ') for x in lines)==n,'resultados distintos: '+suite)
        if suite=='vue-build':require(lines.count('PASS F2 compilaciones y activos Vue')==1,'faltan builds')
        if suite=='keycloak-postgres':
            for marker in ('PASS F1 dos identidades OIDC reales y concesiones explicitas','PASS F1 fixtures SQL eliminados y ausencia verificada','PASS F1 OIDC real + PostgreSQL','PASS F1 contenedor OIDC descartado','PASS F2 cliente institucional sobre API real y recursos Vue compilados','PASS F2 reconciliacion durable sin nueva escritura'):require(lines.count(marker)==1,'falta '+marker)
        results[suite]={'pass':n,'fail':0,'validated':True};evidence[suite]={'path':p,'sha256':expected_hash,'exit_code':0};print('PASS '+suite+': '+str(n),flush=True)
    for p in sorted(logpaths-{v['path'] for v in evidence.values()}):
        lines=Path(p).read_text().splitlines();require(lines and re.fullmatch('EXIT_CODE=\\d+',lines[-1]),'log incompleto: '+p);evidence['attempt:'+Path(p).name]={'path':p,'sha256':digest(p),'exit_code':int(lines[-1].split('=')[1])}
    report={'increment':INC,'status':'INSTITUTIONAL_VUE_ADAPTER_VALIDATED','base_commit':m['base_commit'],'base_summary_sha256':m['base_summary_sha256'],'manifest_sha256':expected,'delta_sha256':delta,'accepted_at_utc':datetime.now(timezone.utc).isoformat(),'new_files_sha256':m['new_files_sha256'],'replaced_files_after_sha256':m['replaced_files_after_sha256'],'logs':evidence,'test_results':results,'previous_distinct_tests_accredited':533,'new_node_tests':12,'new_unit_tests':10,'new_postgres_integration_tests':2,'regression_tests_reexecuted':3,'total_local_tests_executed':15,'cumulative_distinct_tests_accredited':545,'cumulative_sql_control_groups_accredited':25,'full_08d_completed':True,'full_08e_completed':True,'full_08f_completed':False,'current_state':{'real_oidc_local_lab':True,'http_authorization_local_lab':True,'vue_both_profiles_built':True,'institutional_adapter_real_http_sql_validated':True,'browser_indexeddb_real_validated':False,'hypothetical_only':True,'effective_financial_authorization':False,'public_http_measured':False,'production_ready':False,'pending':['browser Vue IndexedDB reload and tabs','HTTP mixed load AUTH-12','TLS and production security','public latency and RSS budget','SP financial environments and common conformance']},'next_increment':'GF-CORE-08F3'}
    summary=RUNS/(INC+'-local-summary.json');require(not summary.exists(),'resumen existente');expected_paths=changed|logpaths
    checks={p:digest(p) for p in expected_paths}
    with summary.open('x') as f:f.write(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    checks[str(summary)]=digest(summary)
    subprocess.run(['git','add','--',*sorted(checks)],check=True);require(paths(git('diff','--cached','--name-only','-z'))==set(checks),'staging inesperado')
    for p,h in checks.items():require(digest(p)==h and sha(git('show',':'+p))==h,'staging distinto: '+p)
    subprocess.run(['git','diff','--cached','--check'],check=True);print('PASS staging exacto:',len(checks));print('SHA-256 resumen:',digest(summary));print('Pruebas distintas acreditadas: 545');print('NEXT_INCREMENT=GF-CORE-08F3')
if __name__=='__main__':
    try:
        if len(sys.argv)==3 and sys.argv[1]=='verify':verify(sys.argv[2]);rc=0
        elif len(sys.argv)==4 and sys.argv[1]=='run':sys.exit(run(sys.argv[2],sys.argv[3]))
        elif len(sys.argv)==8 and sys.argv[1]=='accept':accept(*sys.argv[2:]);rc=0
        else:raise RuntimeError('uso: verify <sha> | run <sha> <batería> | accept <sha> <delta sha> <client> <queries> <vue-build> <keycloak-postgres>')
        print('EXIT_CODE=0');sys.exit(rc)
    except Exception as e:print('FAIL: '+str(e),file=sys.stderr);print('EXIT_CODE=1');sys.exit(1)
