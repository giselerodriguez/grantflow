#!/usr/bin/env python3
"""GF-CORE-08F1: pruebas separadas, evidencia original, aceptación explícita."""
import hashlib,json,os,re,subprocess,sys
from pathlib import Path
from datetime import datetime,timezone
ROOT=Path(__file__).resolve().parents[3];os.chdir(ROOT)
INC='GF-CORE-08F1';RUNS=Path('spec/acceptance/runs');MANIFEST=Path('spec')/(INC+'-manifest.json');BASE=RUNS/'GF-CORE-08E3-local-summary.json'
TESTS={'http':12,'keycloak-postgres':3}
def sha(b):return hashlib.sha256(b).hexdigest()
def digest(p):return sha(Path(p).read_bytes())
def git(*args):return subprocess.check_output(['git',*args])
def paths(b):return {p for p in b.decode().split('\0') if p}
def require(ok,msg):
    if not ok:raise RuntimeError(msg)
def verify(expected):
    require(digest(MANIFEST)==expected,'manifiesto distinto');m=json.loads(MANIFEST.read_text());require(m['increment']==INC,'incremento distinto')
    require(git('rev-parse','HEAD').decode().strip()==m['base_commit'],'HEAD distinto de E3');require(not git('diff','--cached','--name-only'),'index no vacío')
    require(digest(BASE)==m['base_summary_sha256'],'resumen E3 distinto');prev=json.loads(BASE.read_text());require(prev['full_08e_completed'] is True and prev['performance_isolation']['targets_passed']==8 and prev['cumulative_distinct_tests_accredited']==518,'E3 no cerrado')
    for group in ('base_files_sha256','base_manifests_sha256','new_files_sha256'):
        for p,h in m[group].items():require(digest(p)==h,'huella distinta: '+p)
        print(f'PASS {group}: {len(m[group])}',flush=True)
    require(digest('README.md')==m['restored_readme_sha256'],'README distinto')
    require(digest('off-chain/persistence-postgres/pnpm-lock.yaml')==m['base_lockfile_sha256'] and digest('off-chain/frontend-vue/pnpm-lock.yaml')==m['base_vue_lockfile_sha256'],'lockfiles distintos')
    seen=set()
    for p in m['verify_logs_from_summaries']:
        for v in json.loads(Path(p).read_text())['logs'].values():require(digest(v['path'])==v['sha256'],'evidencia distinta: '+v['path']);seen.add(v['path'])
    print('PASS evidencias históricas verificadas:',len(seen),'archivos distintos',flush=True)
    new=set(m['new_files_sha256'])|{str(MANIFEST)};untracked=paths(git('ls-files','--others','--exclude-standard','-z'));tracked=paths(git('diff','--name-only','-z'))
    logs={p for p in untracked if re.fullmatch(rf'spec/acceptance/runs/{INC}-(?:http|keycloak-postgres)-\d{{8}}T\d{{6}}Z\.txt',p)}
    require(not tracked and untracked==new|logs,'inventario inesperado: '+str(sorted(tracked|(untracked^(new|logs)))))
    print('PASS integridad '+INC,flush=True);return m,new,logs

def run(expected,name):
    verify(expected);require(name in TESTS,'batería desconocida');stamp=datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ');log=RUNS/f'{INC}-{name}-{stamp}.txt'
    if name=='http':args=['node','--test','--test-reporter=spec','tests/http.test.mjs'];cwd=ROOT/'off-chain/institutional-http'
    else:args=[sys.executable,'-u','infra/identity/run-keycloak-lab.py'];cwd=ROOT
    with log.open('xb') as f:
        proc=subprocess.Popen(args,cwd=cwd,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
        for line in iter(proc.stdout.readline,b''):f.write(line);f.flush();sys.stdout.buffer.write(line);sys.stdout.buffer.flush()
        rc=proc.wait();marker=f'EXIT_CODE={rc}\n'.encode();f.write(marker);sys.stdout.buffer.write(marker);sys.stdout.buffer.flush()
    print('LOG='+str(log));print('LOG_SHA256='+digest(log));return rc

def accept(expected,delta,http_hash,keycloak_hash):
    m,new,logpaths=verify(expected);require(re.fullmatch('[a-f0-9]{64}',delta),'delta sha inválido')
    results={};evidence={}
    for suite,expected_hash in [('http',http_hash),('keycloak-postgres',keycloak_hash)]:
        candidates=[p for p in logpaths if Path(p).name.startswith(INC+'-'+suite+'-') and digest(p)==expected_hash];require(len(candidates)==1,'log no identificado: '+suite);p=candidates[0];lines=Path(p).read_text().splitlines();n=TESTS[suite]
        for marker in (f'ℹ tests {n}',f'ℹ pass {n}','ℹ fail 0','ℹ cancelled 0','ℹ skipped 0','ℹ todo 0','EXIT_CODE=0'):
            require(lines.count(marker)==1,suite+': '+marker)
        require(lines[-1]=='EXIT_CODE=0' and sum(x.startswith('✔ ') for x in lines)==n,'resultados distintos: '+suite)
        if suite=='keycloak-postgres':
            for marker in ('PASS F1 dos identidades OIDC reales y concesiones explicitas','PASS F1 fixtures SQL eliminados y ausencia verificada','PASS F1 OIDC real + PostgreSQL','PASS F1 contenedor OIDC descartado'):
                require(lines.count(marker)==1,'falta '+marker)
        results[suite]={'pass':n,'fail':0};evidence[suite]={'path':p,'sha256':expected_hash,'exit_code':0};print('PASS '+suite+': '+str(n),flush=True)
    for p in sorted(logpaths-{v['path'] for v in evidence.values()}):
        lines=Path(p).read_text().splitlines();require(lines and re.fullmatch('EXIT_CODE=\\d+',lines[-1]),'log incompleto: '+p);evidence['attempt:'+Path(p).name]={'path':p,'sha256':digest(p),'exit_code':int(lines[-1].split('=')[1])}
    report={'increment':INC,'status':'INSTITUTIONAL_HTTP_LAB_VALIDATED','base_commit':m['base_commit'],'base_summary_sha256':m['base_summary_sha256'],'manifest_sha256':expected,'delta_sha256':delta,'accepted_at_utc':datetime.now(timezone.utc).isoformat(),'new_files_sha256':m['new_files_sha256'],'logs':evidence,'test_results':results,'previous_distinct_tests_accredited':518,'new_node_tests':15,'new_unit_tests':12,'new_postgres_integration_tests':3,'cumulative_distinct_tests_accredited':533,'cumulative_sql_control_groups_accredited':25,'full_08d_completed':True,'full_08e_completed':True,'full_08f_completed':False,'current_state':{'real_oidc_local_lab':True,'http_authorization_local_lab':True,'hypothetical_only':True,'effective_financial_authorization':False,'public_http_measured':False,'production_ready':False,'pending':['Vue durable','HTTP mixed load AUTH-12','TLS and production security','public latency and RSS budget','SP financial environments and common conformance']},'next_increment':'GF-CORE-08F2'}
    summary=RUNS/(INC+'-local-summary.json');require(not summary.exists(),'resumen existente');expected_paths=new|logpaths
    hashes={p:digest(p) for p in expected_paths}
    with summary.open('x') as f:f.write(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    hashes[str(summary)]=digest(summary)
    subprocess.run(['git','add','--',*sorted(hashes)],check=True);require(paths(git('diff','--cached','--name-only','-z'))==set(hashes),'staging inesperado')
    for p,h in hashes.items():require(digest(p)==h and sha(git('show',':'+p))==h,'staging distinto: '+p)
    subprocess.run(['git','diff','--cached','--check'],check=True);print('PASS staging exacto:',len(hashes));print('SHA-256 resumen:',digest(summary));print('Pruebas distintas acreditadas: 533');print('NEXT_INCREMENT=GF-CORE-08F2')
if __name__=='__main__':
    try:
        if len(sys.argv)==3 and sys.argv[1]=='verify':verify(sys.argv[2]);rc=0
        elif len(sys.argv)==4 and sys.argv[1]=='run':rc=run(sys.argv[2],sys.argv[3]);sys.exit(rc)
        elif len(sys.argv)==6 and sys.argv[1]=='accept':accept(*sys.argv[2:]);rc=0
        else:raise RuntimeError('uso: verify <sha> | run <sha> <batería> | accept <sha> <delta sha> <http log sha> <keycloak log sha>')
        print('EXIT_CODE=0');sys.exit(rc)
    except Exception as e:print('FAIL: '+str(e),file=sys.stderr);print('EXIT_CODE=1');sys.exit(1)
