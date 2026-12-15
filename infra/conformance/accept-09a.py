#!/usr/bin/env python3
"""Aceptación GF-CORE-09A. Sin regenerar pruebas al aceptar."""
import hashlib,json,os,re,subprocess,sys
from pathlib import Path
from datetime import datetime,timezone
ROOT=Path(__file__).resolve().parents[2];os.chdir(ROOT)
INC='GF-CORE-09A'; MANIFEST=Path(f'spec/{INC}-manifest.json'); RUNS=Path('spec/acceptance/runs'); SUMMARY=RUNS/f'{INC}-local-summary.json'
BASE=RUNS/'GF-CORE-08F3-local-summary.json'; TEST='off-chain/tests/gf-core09a-conformance.test.mjs'; N=8

def digest(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def git(*args):return subprocess.check_output(['git',*args])
def paths(b):return set(filter(None,b.decode().split('\0')))
def require(ok,msg):
    if not ok:raise RuntimeError(msg)
def verify(expected):
    require(digest(MANIFEST)==expected,'manifiesto distinto');m=json.loads(MANIFEST.read_text());require(m['increment']==INC,'incremento distinto')
    require(git('rev-parse','HEAD').decode().strip()==m['base_commit'],'HEAD distinto de CORE-08F3')
    require(not git('diff','--cached','--name-only') and not git('diff','--name-only'),'cambios en archivos existentes')
    require(digest(BASE)==m['base_summary_sha256'],'resumen 08F3 distinto');prev=json.loads(BASE.read_text());require(prev['status']=='INSTITUTIONAL_LAB_INTEGRATION_VALIDATED' and prev['cumulative_distinct_tests_accredited']==551,'08F3 no cerrado')
    auxiliary=m['base_ignored_files_sha256'];base=m['base_files_sha256']
    require(len(auxiliary)==9 and all(p in base and base[p]==h for p,h in auxiliary.items()),'clasificacion auxiliar distinta')
    tracked=set(base)-set(auxiliary)
    require(len(tracked)==m['base_tracked_files_count']==1898,'cantidad base Git distinta')
    actual=paths(git('ls-files','-z'))
    require(actual==tracked,'inventario Git distinto; faltan: '+str(sorted(tracked-actual))+'; sobran: '+str(sorted(actual-tracked)))
    ignored_now=subprocess.run(['git','check-ignore','-z','--stdin'],input=b'\0'.join(p.encode() for p in sorted(auxiliary))+b'\0',stdout=subprocess.PIPE,check=True).stdout
    require(paths(ignored_now)==set(auxiliary),'archivos auxiliares no ignorados segun Git')
    print('PASS inventario Git:',len(tracked),flush=True)
    print('PASS auxiliares ignorados:',len(auxiliary),flush=True)
    for p,h in m['base_files_sha256'].items():require(digest(p)==h,'base distinta: '+p)
    print('PASS base_files_sha256:',len(m['base_files_sha256']),flush=True)
    for p,h in m['new_files_sha256'].items():require(digest(p)==h,'archivo nuevo distinto: '+p)
    print('PASS new_files_sha256:',len(m['new_files_sha256']),flush=True)
    new=set(m['new_files_sha256'])|{str(MANIFEST)};untracked=paths(git('ls-files','--others','--exclude-standard','-z'))
    logs={p for p in untracked if re.fullmatch(rf'spec/acceptance/runs/{INC}-nominal-\d{{8}}T\d{{6}}Z\.txt',p)}
    require(untracked==new|logs,'archivos inesperados o faltantes: '+str(sorted(untracked^(new|logs))))
    require(not SUMMARY.exists(),'resumen existente')
    print('PASS integridad '+INC,flush=True);return m,new,logs

def run(expected):
    verify(expected);stamp=datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ');log=RUNS/f'{INC}-nominal-{stamp}.txt'
    with log.open('xb') as f:
        p=subprocess.Popen(['node','--test','--test-reporter=spec',TEST],stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
        for line in iter(p.stdout.readline,b''):f.write(line);sys.stdout.buffer.write(line);sys.stdout.buffer.flush()
        rc=p.wait();line=f'EXIT_CODE={rc}\n'.encode();f.write(line);sys.stdout.buffer.write(line);sys.stdout.buffer.flush()
    print('LOG='+str(log));print('LOG_SHA256='+digest(log));return rc

def accept(expected,delta,loghash):
    m,new,logs=verify(expected);require(re.fullmatch('[0-9a-f]{64}',delta),'sha delta inválido')
    matching=[p for p in logs if digest(p)==loghash];require(len(matching)==1,'log no identificado');p=matching[0];lines=Path(p).read_text().splitlines()
    require(lines[-1]=='EXIT_CODE=0','log no exitoso')
    for marker in (f'ℹ tests {N}',f'ℹ pass {N}','ℹ fail 0','ℹ cancelled 0','ℹ skipped 0','ℹ todo 0','PASS 09A 16 checkpoints; C=12M D=10M R=2M S=0','EXIT_CODE=0'):require(lines.count(marker)==1,'control de log: '+marker)
    require(sum(x.startswith('✔ ') for x in lines)==N,'inventario de pruebas distinto')
    evidence={'nominal':{'path':p,'sha256':loghash,'exit_code':0}}
    for other in sorted(logs-{p}):
        end=Path(other).read_text().splitlines()[-1];require(re.fullmatch('EXIT_CODE=\\d+',end),'intento incompleto');evidence['attempt:'+Path(other).name]={'path':other,'sha256':digest(other),'exit_code':int(end.split('=')[1])}
    report={'increment':INC,'status':'NOMINAL_CONFORMANCE_VECTOR_REFERENCE_VALIDATED','accepted_at_utc':datetime.now(timezone.utc).isoformat(),'base_commit':m['base_commit'],'base_summary_sha256':m['base_summary_sha256'],'base_tracked_files_count':m['base_tracked_files_count'],'base_ignored_files_sha256':m['base_ignored_files_sha256'],'inventory_correction':m['inventory_correction'],'manifest_sha256':expected,'delta_sha256':delta,'new_files_sha256':m['new_files_sha256'],'logs':evidence,'previous_distinct_tests_accredited':551,'new_node_tests':N,'cumulative_distinct_tests_accredited':551+N,'cumulative_sql_control_groups_accredited':25,'nominal_checkpoints':16,'reference_nominal_vector_validated':True,'reference_dual_validated':False,'sp_postgresql_financial_validated':False,'sp_cardano_common_validated':False,'full_09_completed':False,'effective_financial_authorization':False,'financial_execution':False,'production_ready':False,'next_increment':'GF-CORE-09B'}
    checks={x:digest(x) for x in new|logs}
    with SUMMARY.open('x') as f:f.write(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    checks[str(SUMMARY)]=digest(SUMMARY);subprocess.run(['git','add','--',*sorted(checks)],check=True)
    require(paths(git('diff','--cached','--name-only','-z'))==set(checks),'staging inesperado')
    for x,h in checks.items():require(digest(x)==h and hashlib.sha256(git('show',':'+x)).hexdigest()==h,'staging distinto: '+x)
    subprocess.run(['git','diff','--cached','--check'],check=True)
    print(f'PASS nominal: {N}/{N}');print('PASS staging exacto:',len(checks));print('SHA-256 resumen:',digest(SUMMARY));print('Pruebas distintas acreditadas: 559');print('NEXT_INCREMENT=GF-CORE-09B')

if __name__=='__main__':
    try:
        if len(sys.argv)==3 and sys.argv[1]=='verify':verify(sys.argv[2]);rc=0
        elif len(sys.argv)==3 and sys.argv[1]=='run':sys.exit(run(sys.argv[2]))
        elif len(sys.argv)==5 and sys.argv[1]=='accept':accept(*sys.argv[2:]);rc=0
        else:raise RuntimeError('uso: verify|run <manifest sha> | accept <manifest sha> <delta sha> <log sha>')
        print('EXIT_CODE=0');sys.exit(rc)
    except Exception as e:print('FAIL: '+str(e),file=sys.stderr);print('EXIT_CODE=1');sys.exit(1)
