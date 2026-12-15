#!/usr/bin/env python3
"""GF-CORE-09B: verifica el padre local 09A y acepta sin repetir pruebas."""
import hashlib,json,os,re,subprocess,sys
from pathlib import Path
from datetime import datetime,timezone
ROOT=Path(__file__).resolve().parents[2];os.chdir(ROOT)
INC='GF-CORE-09B';MANIFEST=Path(f'spec/{INC}-manifest.json');RUNS=Path('spec/acceptance/runs');SUMMARY=RUNS/f'{INC}-local-summary.json'
PREVIOUS_MANIFEST=Path('spec/GF-CORE-09A-manifest.json');PREVIOUS_SUMMARY=RUNS/'GF-CORE-09A-local-summary.json'
TEST='off-chain/tests/gf-core09b-conformance.test.mjs';N=16

def sha(b):return hashlib.sha256(b).hexdigest()
def digest(p):return sha(Path(p).read_bytes())
def git(*args):return subprocess.check_output(['git',*args])
def paths(b):return set(filter(None,b.decode().split('\0')))
def require(ok,msg):
    if not ok:raise RuntimeError(msg)
def check_base(m):
    require(digest(PREVIOUS_MANIFEST)==m['previous_manifest_sha256'],'manifiesto 09A distinto');old=json.loads(PREVIOUS_MANIFEST.read_text())
    require(digest(m['previous_log']['path'])==m['previous_log']['sha256'],'evidencia 09A distinta')
    require(PREVIOUS_SUMMARY.is_file(),'09A debe estar aceptado y con commit antes de aplicar 09B')
    prev=json.loads(PREVIOUS_SUMMARY.read_text());summary_sha=digest(PREVIOUS_SUMMARY)
    for k,v in {'increment':'GF-CORE-09A','status':'NOMINAL_CONFORMANCE_VECTOR_REFERENCE_VALIDATED','manifest_sha256':m['previous_manifest_sha256'],'delta_sha256':m['previous_delta_sha256'],'base_commit':old['base_commit'],'base_summary_sha256':old['base_summary_sha256'],'cumulative_distinct_tests_accredited':559,'new_node_tests':8,'cumulative_sql_control_groups_accredited':25,'nominal_checkpoints':16,'reference_nominal_vector_validated':True,'reference_dual_validated':False,'full_09_completed':False,'sp_postgresql_financial_validated':False,'sp_cardano_common_validated':False,'effective_financial_authorization':False,'financial_execution':False,'production_ready':False,'next_increment':INC,'new_files_sha256':old['new_files_sha256']}.items():require(prev.get(k)==v,'resumen 09A distinto: '+k)
    require(prev['logs']=={'nominal':{**m['previous_log'],'exit_code':0}},'inventario evidencia 09A distinto')
    # No se conoce el SHA del commit del usuario al preparar 09B. Se exige
    # un único padre 08F3 exacto y el conjunto exacto de 12 archivos de 09A.
    chain=git('rev-list','--parents','-n','1','HEAD').decode().split();require(len(chain)==2 and chain[1]==old['base_commit'],'HEAD no es el cierre directo de 09A sobre 08F3')
    delta=set(old['new_files_sha256'])|{str(PREVIOUS_MANIFEST),str(PREVIOUS_SUMMARY),m['previous_log']['path']}
    require(len(delta)==12 and paths(git('diff-tree','--no-commit-id','--name-only','-r','-z','HEAD'))==delta,'archivos del commit 09A distintos')
    files={**old['base_files_sha256'],**old['new_files_sha256'],str(PREVIOUS_MANIFEST):m['previous_manifest_sha256'],m['previous_log']['path']:m['previous_log']['sha256'],str(PREVIOUS_SUMMARY):summary_sha}
    ignored=set(old['base_ignored_files_sha256']);tracked=set(files)-ignored
    require(len(files)==1919 and len(tracked)==1910 and paths(git('ls-files','-z'))==tracked,'inventario base 09A distinto')
    ignored_now=subprocess.run(['git','check-ignore','-z','--stdin'],input=b'\0'.join(p.encode() for p in sorted(ignored))+b'\0',stdout=subprocess.PIPE,check=True).stdout
    require(paths(ignored_now)==ignored,'auxiliares ignorados distintos')
    replacements=m['replaced_files_before_sha256'];require(set(replacements)==set(m['replaced_files_after_sha256']),'reemplazos distintos')
    require(not git('diff','--cached','--name-only') and paths(git('diff','--name-only','-z'))==set(replacements),'cambios previos o reemplazos distintos')
    for p,h in files.items():
        if p in replacements:
            require(h==replacements[p] and sha(git('show','HEAD:'+p))==h,'predecesor distinto: '+p)
        else:require(digest(p)==h,'archivo base distinto: '+p)
    require(sha(git('show','HEAD:'+str(PREVIOUS_SUMMARY)))==summary_sha,'resumen 09A no confirmado')
    print('PASS base 09A: 1910 archivos Git, 9 auxiliares y 1919 huellas',flush=True)
    return chain[0],summary_sha

def verify(expected):
    require(digest(MANIFEST)==expected,'manifiesto 09B distinto');m=json.loads(MANIFEST.read_text());require(m['increment']==INC,'incremento distinto')
    base,summary=check_base(m)
    for group in ['new_files_sha256','replaced_files_after_sha256']:
        for p,h in m[group].items():require(digest(p)==h,'archivo distinto: '+p)
    new=set(m['new_files_sha256'])|{str(MANIFEST)};untracked=paths(git('ls-files','--others','--exclude-standard','-z'))
    logs={p for p in untracked if re.fullmatch(rf'spec/acceptance/runs/{INC}-adversarial-\d{{8}}T\d{{6}}Z\.txt',p)}
    require(untracked==new|logs,'archivos inesperados o faltantes: '+str(sorted(untracked^(new|logs))))
    require(not SUMMARY.exists(),'resumen existente');print('PASS integridad '+INC,flush=True)
    return m,base,summary,new|set(m['replaced_files_after_sha256']),logs

def run(expected):
    verify(expected);stamp=datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ');log=RUNS/f'{INC}-adversarial-{stamp}.txt'
    with log.open('xb') as f:
        p=subprocess.Popen(['node','--test','--test-reporter=spec',TEST],stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
        for line in iter(p.stdout.readline,b''):f.write(line);sys.stdout.buffer.write(line);sys.stdout.buffer.flush()
        rc=p.wait();line=f'EXIT_CODE={rc}\n'.encode();f.write(line);sys.stdout.buffer.write(line);sys.stdout.buffer.flush()
    print('LOG='+str(log));print('LOG_SHA256='+digest(log));return rc

def accept(expected,delta,loghash):
    m,base,summary,changed,logs=verify(expected);require(re.fullmatch('[0-9a-f]{64}',delta),'sha delta inválido')
    matches=[p for p in logs if digest(p)==loghash];require(len(matches)==1,'log no identificado');p=matches[0];lines=Path(p).read_text().splitlines()
    require(lines[-1]=='EXIT_CODE=0','log no exitoso')
    for marker in (f'ℹ tests {N}',f'ℹ pass {N}','ℹ fail 0','ℹ cancelled 0','ℹ skipped 0','ℹ todo 0','PASS 09B ingresos y admisibilidad histórica: 16 checkpoints','PASS 09B aritmética dual: 1728 combinaciones de tasas y residuos','EXIT_CODE=0'):require(lines.count(marker)==1,'control de log: '+marker)
    require(sum(x.startswith('✔ ') for x in lines)==N,'inventario de pruebas distinto')
    evidence={'adversarial':{'path':p,'sha256':loghash,'exit_code':0}}
    for other in sorted(logs-{p}):
        end=Path(other).read_text().splitlines()[-1];require(re.fullmatch(r'EXIT_CODE=\d+',end),'intento incompleto');evidence['attempt:'+Path(other).name]={'path':other,'sha256':digest(other),'exit_code':int(end.split('=')[1])}
    report={'increment':INC,'status':'REFERENCE_NOMINAL_ADVERSARIAL_AND_EXPERIMENTAL_DUAL_MATH_VALIDATED','accepted_at_utc':datetime.now(timezone.utc).isoformat(),'base_commit':base,'base_summary_sha256':summary,'manifest_sha256':expected,'delta_sha256':delta,'new_files_sha256':m['new_files_sha256'],'replaced_files_before_sha256':m['replaced_files_before_sha256'],'replaced_files_after_sha256':m['replaced_files_after_sha256'],'logs':evidence,'previous_distinct_tests_accredited':559,'new_node_tests':N,'cumulative_distinct_tests_accredited':559+N,'cumulative_sql_control_groups_accredited':25,'nominal_checkpoints':16,'dual_rate_combinations':1728,'reference_nominal_vector_validated':True,'reference_nominal_adversarial_validated':True,'dual_arithmetic_and_experimental_plans_validated':True,'reference_dual_validated':False,'sp_postgresql_financial_validated':False,'sp_cardano_common_validated':False,'full_09_completed':False,'effective_financial_authorization':False,'financial_execution':False,'production_ready':False,'next_increment':'GF-CORE-09C'}
    checks={x:digest(x) for x in changed|logs}
    with SUMMARY.open('x') as f:f.write(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    checks[str(SUMMARY)]=digest(SUMMARY);subprocess.run(['git','add','--',*sorted(checks)],check=True)
    require(paths(git('diff','--cached','--name-only','-z'))==set(checks),'staging inesperado')
    for x,h in checks.items():require(digest(x)==h and sha(git('show',':'+x))==h,'staging distinto: '+x)
    subprocess.run(['git','diff','--cached','--check'],check=True)
    print(f'PASS adversarial: {N}/{N}');print('PASS staging exacto:',len(checks));print('SHA-256 resumen:',digest(SUMMARY));print('Pruebas distintas acreditadas: 575');print('NEXT_INCREMENT=GF-CORE-09C')

if __name__=='__main__':
    try:
        if len(sys.argv)==3 and sys.argv[1]=='verify':verify(sys.argv[2]);rc=0
        elif len(sys.argv)==3 and sys.argv[1]=='run':sys.exit(run(sys.argv[2]))
        elif len(sys.argv)==5 and sys.argv[1]=='accept':accept(*sys.argv[2:]);rc=0
        else:raise RuntimeError('uso: verify|run <manifest sha> | accept <manifest sha> <delta sha> <log sha>')
        print('EXIT_CODE=0');sys.exit(rc)
    except Exception as e:print('FAIL: '+str(e),file=sys.stderr);print('EXIT_CODE=1');sys.exit(1)
