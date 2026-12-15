#!/usr/bin/env python3
"""10A: aceptación separada del puerto y de PostgreSQL real; sin repetir campañas."""
import hashlib,json,os,re,subprocess,sys
from pathlib import Path
from datetime import datetime,timezone
ROOT=Path(__file__).resolve().parents[2];os.chdir(ROOT)
INC='GF-CORE-10A';MANIFEST=Path(f'spec/{INC}-manifest.json');RUNS=Path('spec/acceptance/runs');SUMMARY=RUNS/f'{INC}-local-summary.json'
BASES=['GF-CORE-09A','GF-CORE-09B','GF-CORE-09C']
COMMANDS={'boundary':['node','--test','--test-reporter=spec','off-chain/tests/gf-core10a-boundary.test.mjs'],'sql':[sys.executable,'-u','infra/financial-postgres/test-capital.py']}

def sha(data):return hashlib.sha256(data).hexdigest()
def digest(p):return sha(Path(p).read_bytes())
def git(*args):return subprocess.check_output(['git',*args])
def paths(data):return set(filter(None,data.decode().split('\0')))
def require(ok,msg):
    if not ok:raise RuntimeError(msg)
def verify(expected):
    require(digest(MANIFEST)==expected,'manifiesto 10A distinto');m=json.loads(MANIFEST.read_text());require(m['increment']==INC,'incremento distinto')
    require(git('rev-parse','HEAD').decode().strip()==m['base_commit'],'HEAD no es cierre 09C')
    mp=[Path(f'spec/{b}-manifest.json') for b in BASES];sp=[RUNS/f'{b}-local-summary.json' for b in BASES]
    for p,h in zip(mp,m['base_manifest_sha256']):require(digest(p)==h,'manifiesto base distinto: '+str(p))
    a,b,c=[json.loads(p.read_text()) for p in mp]
    require(digest(sp[2])==m['base_summary_sha256'] and sha(git('show','HEAD:'+str(sp[2])))==m['base_summary_sha256'],'resumen 09C distinto')
    require(digest(sp[1])==c['base_summary_sha256'],'resumen 09B distinto');sb=json.loads(sp[1].read_text())
    require(digest(sp[0])==sb['base_summary_sha256'],'resumen 09A distinto')
    summaries=[json.loads(p.read_text()) for p in sp];sc=summaries[-1]
    for k,v in {'increment':'GF-CORE-09C','status':'DUAL_REFERENCE_COMMON_CONTRACT_CUT_VALIDATED','manifest_sha256':m['base_manifest_sha256'][2],'cumulative_distinct_tests_accredited':589,'cumulative_sql_control_groups_accredited':25,'next_increment':'GF-CORE-10','full_09_completed':True,'reference_dual_validated_for_declared_cut':True,'rf_arq_001_validated':False,'sp_postgresql_financial_validated':False}.items():require(sc.get(k)==v,'resumen 09C: '+k)
    require(sc['logs']['dual']=={**m['base_c_log'],'exit_code':0},'log 09C distinto')
    base={**a['base_files_sha256'],**a['new_files_sha256'],**b['new_files_sha256'],**b['replaced_files_after_sha256'],**c['new_files_sha256']}
    for p,h in zip(mp,m['base_manifest_sha256']):base[str(p)]=h
    for p,h in zip(sp,[sb['base_summary_sha256'],c['base_summary_sha256'],m['base_summary_sha256']]):base[str(p)]=h
    for summary in summaries:
        for e in summary['logs'].values():base[e['path']]=e['sha256']
    ignored=set(a['base_ignored_files_sha256']);tracked=set(base)-ignored
    require(len(base)==1942 and len(tracked)==1933 and paths(git('ls-files','-z'))==tracked,'inventario base 09C distinto')
    ignored_now=subprocess.run(['git','check-ignore','-z','--stdin'],input=b'\0'.join(p.encode() for p in sorted(ignored))+b'\0',stdout=subprocess.PIPE,check=True).stdout
    require(paths(ignored_now)==ignored,'auxiliares distintos')
    before=m['replaced_files_before_sha256'];after=m['replaced_files_after_sha256'];require(set(before)==set(after),'reemplazos distintos')
    require(not git('diff','--cached','--name-only') and paths(git('diff','--name-only','-z'))==set(before),'cambios Git inesperados')
    for p,h in base.items():
        if p in before:require(h==before[p] and sha(git('show','HEAD:'+p))==h,'original reemplazado distinto: '+p)
        else:require(digest(p)==h,'archivo base distinto: '+p)
    for p,h in {**m['new_files_sha256'],**after}.items():require(digest(p)==h,'archivo 10A distinto: '+p)
    new=set(m['new_files_sha256'])|{str(MANIFEST)};untracked=paths(git('ls-files','--others','--exclude-standard','-z'))
    logs={p for p in untracked if re.fullmatch(rf'spec/acceptance/runs/{INC}-(boundary|sql)-\d{{8}}T\d{{6}}Z\.txt',p)}
    require(untracked==new|logs,'archivos inesperados/faltantes: '+str(sorted(untracked^(new|logs))))
    require(not SUMMARY.exists(),'resumen ya existe')
    print('PASS base 09C: 1933 archivos Git, 9 auxiliares y 1942 huellas',flush=True);print('PASS integridad '+INC,flush=True)
    return m,new|set(after),logs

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
    if kind=='boundary':
        for x in ('ℹ tests 5','ℹ pass 5','ℹ fail 0','ℹ cancelled 0','ℹ skipped 0','ℹ todo 0'):require(lines.count(x)==1,'control boundary: '+x)
        require(sum(x.startswith('✔ 10A ') for x in lines)==5,'inventario tests boundary')
    else:
        require(sum(x.startswith('PG_VERSION=17.') for x in lines)==1,'versión PostgreSQL inesperada')
        for n in range(1,7):require(sum(x.startswith(f'PASS 10A SQL {n} ') for x in lines)==1,'grupo SQL faltante: '+str(n))
        for x in ('PASS 10A SQL 6/6 grupos; prefijo de capital 3/3','PASS 10A contenedor aislado eliminado'):require(lines.count(x)==1,'control SQL: '+x)

def accept(expected,delta,boundary_hash,sql_hash):
    m,changed,logs=verify(expected);require(re.fullmatch('[0-9a-f]{64}',delta) is not None,'sha delta inválido');evidence={};selected=set()
    for kind,h in [('boundary',boundary_hash),('sql',sql_hash)]:
        matches=[p for p in logs if Path(p).name.startswith(f'{INC}-{kind}-') and digest(p)==h];require(len(matches)==1,'log no identificado: '+kind);p=matches[0];check_log(kind,p);selected.add(p);evidence[kind]={'path':p,'sha256':h,'exit_code':0}
    for p in sorted(logs-selected):
        lines=Path(p).read_text().splitlines();require(lines and re.fullmatch(r'EXIT_CODE=\d+',lines[-1]),'intento incompleto: '+p);evidence['attempt:'+Path(p).name]={'path':p,'sha256':digest(p),'exit_code':int(lines[-1].split('=')[1])}
    report={'increment':INC,'status':'POSTGRES_CAPITAL_ACCOUNTING_LAB_CUT_VALIDATED','accepted_at_utc':datetime.now(timezone.utc).isoformat(),'base_commit':m['base_commit'],'base_summary_sha256':m['base_summary_sha256'],'manifest_sha256':expected,'delta_sha256':delta,'new_files_sha256':m['new_files_sha256'],'replaced_files_before_sha256':m['replaced_files_before_sha256'],'replaced_files_after_sha256':m['replaced_files_after_sha256'],'logs':evidence,'previous_distinct_tests_accredited':589,'new_node_tests':5,'cumulative_distinct_tests_accredited':594,'new_sql_control_groups':6,'cumulative_sql_control_groups_accredited':31,'capital_prefix_checkpoints':3,'capital_accounting_cut_validated':True,'sp_postgresql_financial_validated':False,'rf_arq_001_validated':False,'effective_financial_authorization':False,'external_transfer_validated':False,'production_ready':False,'pending':['full_genesis_and_economic_model','authenticated_external_facts_and_principal_integration','settlement_and_consent','adaptation_and_closing','full_conformance_and_performance'],'next_increment':'GF-CORE-10B'}
    checks={p:digest(p) for p in changed|logs}
    with SUMMARY.open('x') as f:f.write(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    checks[str(SUMMARY)]=digest(SUMMARY);subprocess.run(['git','add','--',*sorted(checks)],check=True)
    require(paths(git('diff','--cached','--name-only','-z'))==set(checks),'staging inesperado')
    for p,h in checks.items():require(digest(p)==h and sha(git('show',':'+p))==h,'staging distinto: '+p)
    subprocess.run(['git','diff','--cached','--check'],check=True)
    print('PASS boundary: 5/5');print('PASS SQL: 6/6');print('PASS staging exacto:',len(checks));print('SHA-256 resumen:',digest(SUMMARY));print('Pruebas distintas acreditadas: 594');print('Grupos SQL acreditados: 31');print('NEXT_INCREMENT=GF-CORE-10B')

if __name__=='__main__':
    try:
        if len(sys.argv)==3 and sys.argv[1]=='verify':verify(sys.argv[2]);rc=0
        elif len(sys.argv)==4 and sys.argv[1]=='run':sys.exit(run(*sys.argv[2:]))
        elif len(sys.argv)==6 and sys.argv[1]=='accept':accept(*sys.argv[2:]);rc=0
        else:raise RuntimeError('uso: verify <sha> | run <sha> boundary|sql | accept <sha> <delta sha> <boundary sha> <sql sha>')
        print('EXIT_CODE=0');sys.exit(rc)
    except Exception as e:print('FAIL: '+str(e),file=sys.stderr);print('EXIT_CODE=1');sys.exit(1)
