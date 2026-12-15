#!/usr/bin/env python3
"""GF-CORE-09C: verificar cierre real de 09B, ejecutar una batería, aceptar sin repetir."""
import hashlib,json,os,re,subprocess,sys
from pathlib import Path
from datetime import datetime,timezone
ROOT=Path(__file__).resolve().parents[2];os.chdir(ROOT)
INC='GF-CORE-09C';MANIFEST=Path(f'spec/{INC}-manifest.json');RUNS=Path('spec/acceptance/runs');SUMMARY=RUNS/f'{INC}-local-summary.json'
A=Path('spec/GF-CORE-09A-manifest.json');B=Path('spec/GF-CORE-09B-manifest.json');SA=RUNS/'GF-CORE-09A-local-summary.json';SB=RUNS/'GF-CORE-09B-local-summary.json'
TEST='off-chain/tests/gf-core09c-dual.test.mjs';N=14

def sha(b):return hashlib.sha256(b).hexdigest()
def digest(p):return sha(Path(p).read_bytes())
def git(*args):return subprocess.check_output(['git',*args])
def paths(b):return set(filter(None,b.decode().split('\0')))
def require(ok,msg):
    if not ok:raise RuntimeError(msg)
def check_base(m):
    require(git('rev-parse','HEAD').decode().strip()==m['base_commit'],'HEAD no es cierre 09B')
    require(digest(A)==m['previous_a_manifest_sha256'] and digest(B)==m['previous_b_manifest_sha256'],'manifiestos anteriores distintos')
    require(digest(SB)==m['base_summary_sha256'],'resumen 09B distinto');a=json.loads(A.read_text());b=json.loads(B.read_text());prev=json.loads(SB.read_text())
    require(prev.get('increment')=='GF-CORE-09B' and prev.get('status')=='REFERENCE_NOMINAL_ADVERSARIAL_AND_EXPERIMENTAL_DUAL_MATH_VALIDATED' and prev.get('manifest_sha256')==m['previous_b_manifest_sha256'] and prev.get('cumulative_distinct_tests_accredited')==575 and prev.get('cumulative_sql_control_groups_accredited')==25 and prev.get('next_increment')==INC and prev.get('reference_dual_validated') is False,'estado 09B distinto')
    a_summary_sha=prev['base_summary_sha256'];require(digest(SA)==a_summary_sha,'resumen 09A distinto')
    require(prev['logs']['adversarial']=={**m['previous_b_log'],'exit_code':0},'log 09B distinto')
    files={**a['base_files_sha256'],**a['new_files_sha256'],**b['new_files_sha256'],**b['replaced_files_after_sha256'],str(A):m['previous_a_manifest_sha256'],str(B):m['previous_b_manifest_sha256'],str(SA):a_summary_sha,str(SB):m['base_summary_sha256'],b['previous_log']['path']:b['previous_log']['sha256'],m['previous_b_log']['path']:m['previous_b_log']['sha256']}
    for key,e in prev['logs'].items():
        if key!='adversarial':files[e['path']]=e['sha256']
    ignored=set(a['base_ignored_files_sha256']);tracked=set(files)-ignored
    require(len(files)==1928 and len(tracked)==1919 and paths(git('ls-files','-z'))==tracked,'inventario base 09B distinto')
    ignored_now=subprocess.run(['git','check-ignore','-z','--stdin'],input=b'\0'.join(p.encode() for p in sorted(ignored))+b'\0',stdout=subprocess.PIPE,check=True).stdout
    require(paths(ignored_now)==ignored,'auxiliares ignorados distintos')
    require(not git('diff','--cached','--name-only') and not git('diff','--name-only'),'cambios previos inesperados')
    for p,h in files.items():require(digest(p)==h,'archivo base distinto: '+p)
    require(sha(git('show','HEAD:'+str(SB)))==m['base_summary_sha256'],'resumen 09B no confirmado')
    print('PASS base 09B: 1919 archivos Git, 9 auxiliares y 1928 huellas',flush=True)

def verify(expected):
    require(digest(MANIFEST)==expected,'manifiesto 09C distinto');m=json.loads(MANIFEST.read_text());require(m['increment']==INC,'incremento distinto')
    check_base(m)
    for p,h in m['new_files_sha256'].items():require(digest(p)==h,'archivo distinto: '+p)
    new=set(m['new_files_sha256'])|{str(MANIFEST)};untracked=paths(git('ls-files','--others','--exclude-standard','-z'))
    logs={p for p in untracked if re.fullmatch(rf'spec/acceptance/runs/{INC}-dual-\d{{8}}T\d{{6}}Z\.txt',p)}
    require(untracked==new|logs,'archivos inesperados o faltantes: '+str(sorted(untracked^(new|logs))))
    require(not SUMMARY.exists(),'resumen existente');print('PASS integridad '+INC,flush=True)
    return m,new,logs

def run(expected):
    verify(expected);stamp=datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ');log=RUNS/f'{INC}-dual-{stamp}.txt'
    with log.open('xb') as f:
        p=subprocess.Popen(['node','--test','--test-reporter=spec',TEST],stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
        for line in iter(p.stdout.readline,b''):f.write(line);sys.stdout.buffer.write(line);sys.stdout.buffer.flush()
        rc=p.wait();line=f'EXIT_CODE={rc}\n'.encode();f.write(line);sys.stdout.buffer.write(line);sys.stdout.buffer.flush()
    print('LOG='+str(log));print('LOG_SHA256='+digest(log));return rc

def accept(expected,delta,loghash):
    m,changed,logs=verify(expected);require(re.fullmatch('[0-9a-f]{64}',delta),'sha delta inválido')
    matches=[p for p in logs if digest(p)==loghash];require(len(matches)==1,'log no identificado');p=matches[0];lines=Path(p).read_text().splitlines()
    require(lines[-1]=='EXIT_CODE=0','log no exitoso')
    for marker in (f'ℹ tests {N}',f'ℹ pass {N}','ℹ fail 0','ℹ cancelled 0','ℹ skipped 0','ℹ todo 0','PASS 09C 12 checkpoints duales: C=20 D=7 R=13 S=0 P=44','EXIT_CODE=0'):require(lines.count(marker)==1,'control de log: '+marker)
    require(sum(x.startswith('✔ ') for x in lines)==N,'inventario de pruebas distinto')
    evidence={'dual':{'path':p,'sha256':loghash,'exit_code':0}}
    for other in sorted(logs-{p}):
        end=Path(other).read_text().splitlines()[-1];require(re.fullmatch(r'EXIT_CODE=\d+',end),'intento incompleto');evidence['attempt:'+Path(other).name]={'path':other,'sha256':digest(other),'exit_code':int(end.split('=')[1])}
    report={'increment':INC,'status':'DUAL_REFERENCE_COMMON_CONTRACT_CUT_VALIDATED','accepted_at_utc':datetime.now(timezone.utc).isoformat(),'base_commit':m['base_commit'],'base_summary_sha256':m['base_summary_sha256'],'manifest_sha256':expected,'delta_sha256':delta,'new_files_sha256':m['new_files_sha256'],'logs':evidence,'previous_distinct_tests_accredited':575,'new_node_tests':N,'cumulative_distinct_tests_accredited':575+N,'cumulative_sql_control_groups_accredited':25,'nominal_checkpoints':16,'dual_checkpoints':12,'reference_nominal_vector_validated':True,'reference_nominal_adversarial_validated':True,'dual_arithmetic_and_experimental_plans_validated':True,'reference_dual_validated_for_declared_cut':True,'full_09_completed':True,'full_09_scope':'contract and executable Reference vector for declared Atomic cut; not all target capabilities','sp_postgresql_financial_validated':False,'sp_cardano_common_validated':False,'rf_arq_001_validated':False,'effective_financial_authorization':False,'financial_execution':False,'production_ready':False,'legacy_scenario_code_digest':m['legacy_scenario_code_digest'],'pending_target_capabilities':['general_consented_rule_base_and_authority_revision','partitionable_when_applicable','effective_evidence_and_recovery','three_environment_conformance','multitechnology_integration_and_comparison'],'next_increment':'GF-CORE-10'}
    checks={x:digest(x) for x in changed|logs}
    with SUMMARY.open('x') as f:f.write(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    checks[str(SUMMARY)]=digest(SUMMARY);subprocess.run(['git','add','--',*sorted(checks)],check=True)
    require(paths(git('diff','--cached','--name-only','-z'))==set(checks),'staging inesperado')
    for x,h in checks.items():require(digest(x)==h and sha(git('show',':'+x))==h,'staging distinto: '+x)
    subprocess.run(['git','diff','--cached','--check'],check=True)
    print(f'PASS dual: {N}/{N}');print('PASS staging exacto:',len(checks));print('SHA-256 resumen:',digest(SUMMARY));print('Pruebas distintas acreditadas:',575+N);print('NEXT_INCREMENT=GF-CORE-10')

if __name__=='__main__':
    try:
        if len(sys.argv)==3 and sys.argv[1]=='verify':verify(sys.argv[2]);rc=0
        elif len(sys.argv)==3 and sys.argv[1]=='run':sys.exit(run(sys.argv[2]))
        elif len(sys.argv)==5 and sys.argv[1]=='accept':accept(*sys.argv[2:]);rc=0
        else:raise RuntimeError('uso: verify|run <manifest sha> | accept <manifest sha> <delta sha> <log sha>')
        print('EXIT_CODE=0');sys.exit(rc)
    except Exception as e:print('FAIL: '+str(e),file=sys.stderr);print('EXIT_CODE=1');sys.exit(1)
