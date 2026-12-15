#!/usr/bin/env python3
"""Verificación acumulada, campaña de reinicio y staging exacto de D5."""
import hashlib,json,os,re,subprocess,sys
from pathlib import Path
from datetime import datetime,timezone
ROOT=Path(__file__).resolve().parents[3];os.chdir(ROOT)
INC='GF-CORE-08D5';RUNS=Path('spec/acceptance/runs');MANIFEST=Path(f'spec/{INC}-manifest.json');SUMMARY=RUNS/f'{INC}-local-summary.json'
BASE=RUNS/'GF-CORE-08D4-local-summary.json';BASE_MANIFEST=Path('spec/GF-CORE-08D4-manifest.json')
def sha(b):return hashlib.sha256(b).hexdigest()
def file_sha(p):return sha(Path(p).read_bytes())
def git(*args):return subprocess.check_output(['git',*args])
def paths(b):return {p for p in b.decode().split('\0') if p}
def require(ok,msg):
    if not ok:raise RuntimeError(msg)
def changed():return paths(git('diff','--name-only','-z'))|paths(git('ls-files','--others','--exclude-standard','-z'))
def allowed(p):return p in ('README.md','.github/workflows/ci.yml') or p.startswith(('infra/scripts/','experiments/'))
def load(expected):
    require(file_sha(MANIFEST)==expected,'Manifest distinto');m=json.loads(MANIFEST.read_text());require(m['increment']==INC,'Incremento distinto');return m
def deliveries(m):return {**m['new_files_sha256'],str(MANIFEST):file_sha(MANIFEST)}
def logfiles():return sorted(p for p in RUNS.glob(f'{INC}-restart-*.txt') if re.fullmatch(rf'{INC}-restart-\d{{8}}T\d{{6}}Z\.txt',p.name))
def failed_attempts(m):
    records = m['preserved_failed_attempts_sha256']
    for path,digest in records.items():
        p=Path(path)
        require(p in logfiles() and file_sha(p)==digest,'Evidencia negativa ausente o distinta: '+path)
        text=p.read_text()
        require(re.findall(r'^EXIT_CODE=(\d+)$',text,re.M)==['1'] and text.rstrip().endswith('EXIT_CODE=1'),'Resultado negativo distinto')
        require(text.splitlines().count('FAIL D5: puerto cambió')==1,'Causa histórica distinta')
    return records

def verify(m,evidence=()):
    require(git('rev-parse','HEAD').decode().strip()==m['base_commit'],'HEAD distinto de D4')
    require(not git('diff','--cached','--name-only') and not SUMMARY.exists(),'Cierre iniciado')
    for group in ('base_files_sha256','base_manifests_sha256','local_evidence_sha256_from_report','new_files_sha256'):
        for p,h in m[group].items():require(file_sha(p)==h,f'Huella distinta: {p}')
        print(f'PASS {group}: {len(m[group])}')
    require(file_sha(BASE)==m['base_summary_sha256'],'Resumen D4 distinto');prev=json.loads(BASE.read_text());old=json.loads(BASE_MANIFEST.read_text())
    expected={**old['new_files_sha256'],str(BASE_MANIFEST):file_sha(BASE_MANIFEST),str(BASE):file_sha(BASE),**{v['path']:v['sha256'] for v in prev['logs'].values()}}
    require(len(expected)==10 and paths(git('diff-tree','--no-commit-id','--name-only','-r','-z','HEAD'))==set(expected),'Commit D4 distinto')
    for p,h in expected.items():require(sha(git('show',f'HEAD:{p}'))==h and file_sha(p)==h,f'Bytes D4 distintos: {p}')
    require(prev['increment']=='GF-CORE-08D4' and prev['status']=='DURABLE_RECOVERY_LOCAL_VALIDATED','D4 no aceptado')
    require(prev['cumulative_distinct_tests_accredited']==501 and prev['cumulative_sql_control_groups_accredited']==25,'Acumulado distinto')
    for key in ('full_08d1_completed','full_08d2_completed','full_08d3_completed','full_08d4_completed'):
        require(prev[key] is True,f'Pendiente: {key}')
    for group,keys in m['required_prior_flags'].items():
        for key in keys:require(prev[group][key] is True,f'Garantía pendiente: {group}.{key}')
    require(not prev['application_writes_exposed'] and not prev['financial_execution'] and not prev['production_ready'] and not prev['gate_e_completed'],'Alcance distinto')
    log_count=0;prior_paths=set()
    for p in m['verify_logs_from_summaries']:
        s=json.loads(Path(p).read_text())
        for x in s['logs'].values():
            require(file_sha(x['path'])==x['sha256'],f'Evidencia distinta: {x["path"]}')
            prior_paths.add(x['path']);log_count+=1
    print('PASS evidencias históricas verificadas:',len(prior_paths),'archivos distintos')
    require(file_sha('off-chain/persistence-postgres/pnpm-lock.yaml')==m['base_lockfile_sha256'] and file_sha('off-chain/frontend-vue/pnpm-lock.yaml')==m['base_vue_lockfile_sha256'],'Lockfiles distintos')
    expected=set(deliveries(m));require(expected<=paths(git('ls-files','--others','--exclude-standard','-z')),'Faltan archivos nuevos')
    external=changed()-expected-set(evidence)-set(failed_attempts(m));require(all(allowed(p) for p in external),f'Cambios no clasificados: {sorted(external)}')
    print('PASS inventario externo delimitado:',len(external));print('PASS integridad',INC)
    return prev,external,len(prior_paths)
def run(m):
    require(set(map(str,logfiles()))==set(failed_attempts(m)),'Ya existe otro log; conservar antes de decidir repetir');verify(m)
    stamp=datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ');log=RUNS/f'{INC}-restart-{stamp}.txt';print('CAMPAÑA: restart',flush=True)
    with log.open('xb') as f:
        proc=subprocess.Popen([sys.executable,'-u','infra/postgres/tests/009_restart_lab.py'],stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
        for line in iter(proc.stdout.readline,b''):
            f.write(line);f.flush();sys.stdout.buffer.write(line);sys.stdout.buffer.flush()
        rc=proc.wait();marker=f'EXIT_CODE={rc}\n'.encode();f.write(marker);sys.stdout.buffer.write(marker);sys.stdout.buffer.flush()
    print('LOG='+str(log));return rc
def accept(m,delta_sha):
    require(re.fullmatch('[a-f0-9]{64}',delta_sha) is not None,'SHA delta inválido')
    failed=failed_attempts(m);files=[p for p in logfiles() if str(p) not in failed];require(len(files)==1,'Log de reinicio corregido ausente o ambiguo');p=files[0];text=p.read_text();lines=text.splitlines()
    require(re.findall(r'^EXIT_CODE=(\d+)$',text,re.M)==['0'] and text.rstrip().endswith('EXIT_CODE=0'),'Reinicio no acreditado')
    for marker in m['restart_markers']:require(lines.count(marker)==1,f'Marcador ausente: {marker}')
    found=re.findall(r'^PASS C4 fresh migration=(\d{3}) sha256=([a-f0-9]{64})$',text,re.M)
    require([v for v,h in found]==[f'{i:03}' for i in range(1,7)],'Secuencia fresca distinta')
    for version,digest in found:
        files=list(Path('infra/postgres/migrations').glob(f'{version}_*.sql'));require(len(files)==1 and file_sha(files[0])==digest,'Migración fresca distinta')
    require(len(re.findall(r'^D5_ISOLATED_CONTAINER=grantflow-d5-[a-f0-9]{32}$',text,re.M))==1,'Contenedor no identificado')
    rebound=re.findall(r'^D5_PORT_REBOUND before=(\d+) after=(\d+) changed=(true|false)$',text,re.M)
    require(len(rebound)==1,'Resolución de puerto no acreditada')
    before,after,changed_port=rebound[0]
    require(all(0<int(x)<=65535 and int(x)!=55440 for x in (before,after)) and (changed_port=='true')==(before!=after),'Puerto de prueba inválido')
    prev,external,n=verify(m,[str(p)]);ext={x:file_sha(x) for x in external}
    logs={'restart':{'path':str(p),'sha256':file_sha(p),'exit_code':0},**{f'restart-failed-{i}':{'path':path,'sha256':digest,'exit_code':1} for i,(path,digest) in enumerate(sorted(failed.items()),1)}}
    summary={**prev,'increment':INC,'status':'REPOSITORY_GATES_LOCAL_VALIDATED','accepted_at_utc':datetime.now(timezone.utc).isoformat(),'base_commit':m['base_commit'],'base_summary_sha256':m['base_summary_sha256'],'manifest_sha256':file_sha(MANIFEST),'delta_sha256':delta_sha,
      **{k:m[k] for k in ('base_files_sha256','base_manifests_sha256','base_lockfile_sha256','base_vue_lockfile_sha256','new_files_sha256','replaced_files_before_sha256','replaced_files_after_sha256','deleted_files')},'local_evidence_sha256':m['local_evidence_sha256_from_report'],
      'previous_distinct_tests_accredited':501,'new_node_tests':0,'new_unit_tests':0,'new_postgres_integration_tests':0,'regression_tests_reexecuted':0,'total_local_tests_executed':0,'cumulative_distinct_tests_accredited':501,'new_sql_control_groups_accredited':0,'cumulative_sql_control_groups_accredited':25,'full_historical_regression_reexecuted':False,'test_results':{},'independent_validation':m['independent'],'logs':logs,
      'integration_campaigns':{'restart':{'passed':True,'clean_migrations':dict(found),'new_process':True,'same_volume':True,'exact_domain_and_receipts':True,'retired_identity_reserved':True,'explicit_replay_no_duplicate':True,'cleanup_verified':True,'not_node_test':True,'port_before':int(before),'port_after':int(after),'port_changed':changed_port=='true'}},'historical_evidence_files_verified':n,
      'repository_gate_matrix':m['gate_matrix'],'gate_a_repository_validated':True,'gate_b_repository_validated':True,'gate_c_repository_validated':True,'gate_d_repository_validated':True,'gate_e_repository_validated':True,'gate_e_completed':False,'full_08d5_completed':True,'full_08d_completed':True,'completion_scope':'Laboratorio institucional hipotético; no habilita HTTP ni finanzas',
      'recovery':{**prev['recovery'],'controlled_server_restart_validated':True,'server_crash_recovery_validated':False,'storage_failure_validated':False},'fresh_final_schema_001_006_validated':True,'fresh_bootstrap_equivalent_not_original_scripts':True,'retention_policy_finalized':False,'technical_audit':{**prev['technical_audit'],'d5_operational_code_changed':False,'d5_additional_client_roundtrips':0,'latency_p95_measured':False,'latency_p99_measured':False},'external_work_preserved_at_close':sorted(external),'application_writes_exposed':False,'effective_authorization':False,'financial_execution':False,'production_ready':False,'next_increment':'GF-CORE-08E'}
    expected={**deliveries(m),**failed,str(p):file_sha(p)};require(changed()==set(expected)|external,'Inventario cambió')
    with SUMMARY.open('x',encoding='utf-8') as f:f.write(json.dumps(summary,ensure_ascii=False,indent=2)+'\n')
    expected[str(SUMMARY)]=file_sha(SUMMARY)
    subprocess.run(['git','add','--',*sorted(expected)],check=True)
    require(paths(git('diff','--cached','--name-only','-z'))==set(expected),'Staging distinto')
    for p,h in expected.items():require(sha(git('show',f':{p}'))==h and file_sha(p)==h,f'Bytes distintos: {p}')
    for p,h in ext.items():require(file_sha(p)==h,f'Trabajo externo modificado: {p}')
    subprocess.run(['git','diff','--cached','--check'],check=True)
    print('PASS cinco puertas del repositorio (alcance laboratorio)');print(f'PASS staging exacto e integridad: {len(expected)}/{len(expected)}');print('PASS trabajos externos preservados:',len(external));print('Pruebas distintas acreditadas: 501');print('Grupos SQL acreditados: 25');print('Campañas integrales nuevas: 1');print('SHA-256 resumen:',file_sha(SUMMARY));print('NEXT_INCREMENT=GF-CORE-08E');return 0
def main():
    args=sys.argv[1:]
    if len(args)==2 and args[0]=='verify':verify(load(args[1]));return 0
    if len(args)==2 and args[0]=='run':return run(load(args[1]))
    if len(args)==3 and args[0]=='accept':return accept(load(args[1]),args[2])
    raise RuntimeError('Uso: verify <sha-manifest> | run <sha-manifest> | accept <sha-manifest> <sha-delta>')
if __name__=='__main__':
    try:
        rc=main()
        if len(sys.argv)<2 or sys.argv[1]!='run':print(f'EXIT_CODE={rc}')
    except Exception as e:
        print(f'FAIL: {e}',file=sys.stderr);print('EXIT_CODE=1');rc=1
    sys.exit(rc)
