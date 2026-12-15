#!/usr/bin/env python3
"""10B: verifica base exacta, ejecuta baterías separadas, preserva intentos."""
import hashlib,json,os,re,subprocess,sys
from pathlib import Path
from datetime import datetime,timezone
ROOT=Path(__file__).resolve().parents[2];os.chdir(ROOT)
INC='GF-CORE-10B';MANIFEST=Path(f'spec/{INC}-manifest.json');RUNS=Path('spec/acceptance/runs');SUMMARY=RUNS/f'{INC}-local-summary.json'
BASES=['GF-CORE-09A','GF-CORE-09B','GF-CORE-09C','GF-CORE-10A']
COMMANDS={'port':['node','--test','--test-reporter=spec','off-chain/tests/gf-core10b-transitions.test.mjs'],'sql':[sys.executable,'-B','-u','infra/financial-postgres/test-transitions.py']}
def sha(b):return hashlib.sha256(b).hexdigest()
def digest(p):return sha(Path(p).read_bytes())
def git(*args):return subprocess.check_output(['git',*args])
def paths(b):return set(filter(None,b.decode().split('\0')))
def require(ok,msg):
    if not ok:raise RuntimeError(msg)
def verify(expected):
    require(digest(MANIFEST)==expected,'manifiesto 10B distinto');m=json.loads(MANIFEST.read_text());require(m['increment']==INC,'incremento distinto')
    require(git('rev-parse','HEAD').decode().strip()==m['base_commit'],'HEAD no es cierre 10A')
    mp=[Path(f'spec/{b}-manifest.json') for b in BASES];sp=[RUNS/f'{b}-local-summary.json' for b in BASES]
    for p,h in zip(mp,m['base_manifest_sha256'],strict=True):require(digest(p)==h,'manifiesto base distinto: '+str(p))
    a,b,c,d=[json.loads(p.read_text()) for p in mp];summaries=[json.loads(p.read_text()) for p in sp];sa,sb,sc,sd=summaries
    sh=[sb['base_summary_sha256'],c['base_summary_sha256'],d['base_summary_sha256'],m['base_summary_sha256']]
    for p,h in zip(sp,sh,strict=True):require(digest(p)==h and sha(git('show','HEAD:'+str(p)))==h,'resumen base distinto: '+str(p))
    for k,v in {'increment':'GF-CORE-10A','status':'POSTGRES_CAPITAL_ACCOUNTING_LAB_CUT_VALIDATED','manifest_sha256':m['base_manifest_sha256'][-1],'cumulative_distinct_tests_accredited':594,'cumulative_sql_control_groups_accredited':31,'next_increment':INC,'capital_accounting_cut_validated':True,'sp_postgresql_financial_validated':False,'rf_arq_001_validated':False}.items():require(sd.get(k)==v,'resumen 10A: '+k)
    for kind,e in m['base_a_logs'].items():require(sd['logs'][kind]=={**e,'exit_code':0},'log 10A distinto: '+kind)
    base={**a['base_files_sha256'],**a['new_files_sha256'],**b['new_files_sha256'],**b['replaced_files_after_sha256'],**c['new_files_sha256'],**d['new_files_sha256'],**d['replaced_files_after_sha256']}
    for p,h in zip(mp,m['base_manifest_sha256'],strict=True):base[str(p)]=h
    for p,h in zip(sp,sh,strict=True):base[str(p)]=h
    for summary in summaries:
        for e in summary['logs'].values():base[e['path']]=e['sha256']
    ignored=set(a['base_ignored_files_sha256']);tracked=set(base)-ignored
    require(len(base)==1955 and len(tracked)==1946 and paths(git('ls-files','-z'))==tracked,'inventario base 10A distinto')
    ignored_now=subprocess.run(['git','check-ignore','-z','--stdin'],input=b'\0'.join(p.encode() for p in sorted(ignored))+b'\0',stdout=subprocess.PIPE,check=True).stdout
    require(paths(ignored_now)==ignored,'auxiliares distintos')
    require(not git('diff','--cached','--name-only') and not git('diff','--name-only'),'cambios Git inesperados')
    for p,h in base.items():require(digest(p)==h,'archivo base distinto: '+p)
    for p,h in m['new_files_sha256'].items():require(digest(p)==h,'archivo 10B distinto: '+p)
    new=set(m['new_files_sha256'])|{str(MANIFEST)};untracked=paths(git('ls-files','--others','--exclude-standard','-z'))
    logs={p for p in untracked if re.fullmatch(rf'spec/acceptance/runs/{INC}-(port|sql)-\d{{8}}T\d{{6}}Z\.txt',p)}
    require(untracked==new|logs,'archivos inesperados/faltantes: '+str(sorted(untracked^(new|logs))))
    for p,h in m['fix01']['previous_log_sha256'].items():
        require(p in logs and digest(p)==h,'evidencia previa FIX01 distinta: '+p)
    print('PASS FIX01: puerto y primer intento SQL preservados',flush=True)
    require(not SUMMARY.exists(),'resumen ya existe')
    print('PASS base 10A: 1946 archivos Git, 9 auxiliares y 1955 huellas',flush=True);print('PASS integridad '+INC,flush=True)
    return m,new,logs

def run(expected,kind):
    require(kind in COMMANDS,'batería desconocida');verify(expected)
    stamp=datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ');log=RUNS/f'{INC}-{kind}-{stamp}.txt'
    with log.open('xb') as f:
        p=subprocess.Popen(COMMANDS[kind],stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
        for line in iter(p.stdout.readline,b''):f.write(line);sys.stdout.buffer.write(line);sys.stdout.buffer.flush()
        rc=p.wait();line=f'EXIT_CODE={rc}\n'.encode();f.write(line);sys.stdout.buffer.write(line);sys.stdout.buffer.flush()
    print('LOG='+str(log));print('LOG_SHA256='+digest(log));return rc

def check_log(kind,p):
    lines=Path(p).read_text().splitlines();require(lines and lines[-1]=='EXIT_CODE=0' and lines.count('EXIT_CODE=0')==1,'log no exitoso: '+kind)
    if kind=='port':
        for x in ('ℹ tests 6','ℹ pass 6','ℹ fail 0','ℹ cancelled 0','ℹ skipped 0','ℹ todo 0'):require(lines.count(x)==1,'control port: '+x)
        require(sum(x.startswith('✔ 10B ') for x in lines)==6,'inventario tests port')
    else:
        require(sum(x.startswith('PG_VERSION=17.') for x in lines)==1,'versión PostgreSQL inesperada')
        for n in range(1,9):require(sum(x.startswith(f'PASS 10B SQL {n} ') for x in lines)==1,'grupo SQL faltante: '+str(n))
        for x in ('PASS 10B SQL 8/8 grupos; vector dual 12/12','PASS 10B contenedor aislado eliminado'):require(lines.count(x)==1,'control SQL: '+x)

def accept(expected,delta,port_hash,sql_hash):
    m,changed,logs=verify(expected);require(re.fullmatch('[0-9a-f]{64}',delta) is not None,'sha delta inválido');evidence={};selected=set()
    for kind,h in [('port',port_hash),('sql',sql_hash)]:
        matches=[p for p in logs if Path(p).name.startswith(f'{INC}-{kind}-') and digest(p)==h];require(len(matches)==1,'log no identificado: '+kind);p=matches[0];check_log(kind,p);selected.add(p);evidence[kind]={'path':p,'sha256':h,'exit_code':0}
    for p in sorted(logs-selected):
        lines=Path(p).read_text().splitlines();require(lines and re.fullmatch(r'EXIT_CODE=\d+',lines[-1]),'intento incompleto: '+p);evidence['attempt:'+Path(p).name]={'path':p,'sha256':digest(p),'exit_code':int(lines[-1].split('=')[1])}
    report={'increment':INC,'status':'POSTGRES_DUAL_TRANSITIONS_LAB_CUT_VALIDATED','accepted_at_utc':datetime.now(timezone.utc).isoformat(),'base_commit':m['base_commit'],'base_summary_sha256':m['base_summary_sha256'],'manifest_sha256':expected,'delta_sha256':delta,'new_files_sha256':m['new_files_sha256'],'logs':evidence,'previous_distinct_tests_accredited':594,'new_node_tests':6,'cumulative_distinct_tests_accredited':600,'new_sql_control_groups':8,'cumulative_sql_control_groups_accredited':39,'dual_vector_checkpoints':12,'sp_postgresql_financial_validated':False,'rf_arq_001_validated':False,'effective_financial_authorization':False,'external_transfer_validated':False,'production_ready':False,'pending':['authenticated_time_and_external_facts','principal_integration','general_eligibility_and_authority_changes','reference_parity_for_rule_and_delegation_revision','financial_AE_GM_projection_and_preparation','full_conformance_concurrency_failure_recovery_performance'],'next_increment':'GF-CORE-10C'}
    checks={p:digest(p) for p in changed|logs}
    with SUMMARY.open('x') as f:f.write(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    checks[str(SUMMARY)]=digest(SUMMARY);subprocess.run(['git','add','--',*sorted(checks)],check=True)
    require(paths(git('diff','--cached','--name-only','-z'))==set(checks),'staging inesperado')
    for p,h in checks.items():require(digest(p)==h and sha(git('show',':'+p))==h,'staging distinto: '+p)
    subprocess.run(['git','diff','--cached','--check'],check=True)
    print('PASS port: 6/6');print('PASS SQL: 8/8');print('PASS staging exacto:',len(checks));print('SHA-256 resumen:',digest(SUMMARY));print('Pruebas distintas acreditadas: 600');print('Grupos SQL acreditados: 39');print('NEXT_INCREMENT=GF-CORE-10C')

if __name__=='__main__':
    try:
        if len(sys.argv)==3 and sys.argv[1]=='verify':verify(sys.argv[2]);rc=0
        elif len(sys.argv)==4 and sys.argv[1]=='run':sys.exit(run(*sys.argv[2:]))
        elif len(sys.argv)==6 and sys.argv[1]=='accept':accept(*sys.argv[2:]);rc=0
        else:raise RuntimeError('uso: verify <sha> | run <sha> port|sql | accept <sha> <delta sha> <port sha> <sql sha>')
        print('EXIT_CODE=0');sys.exit(rc)
    except Exception as e:print('FAIL: '+str(e),file=sys.stderr);print('EXIT_CODE=1');sys.exit(1)
