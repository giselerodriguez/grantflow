#!/usr/bin/env python3
"""D4: verificación de D3 cerrado, ejecución individual, aceptación sin commit."""
import hashlib,json,os,re,subprocess,sys
from datetime import datetime,timezone
from pathlib import Path
ROOT=Path(__file__).resolve().parents[3];os.chdir(ROOT)
INC='GF-CORE-08D4';RUNS=Path('spec/acceptance/runs');MANIFEST=Path(f'spec/{INC}-manifest.json');SUMMARY=RUNS/f'{INC}-local-summary.json'
BASE=RUNS/'GF-CORE-08D3-local-summary.json';BASE_MANIFEST=Path('spec/GF-CORE-08D3-manifest.json');PACKAGE=Path('off-chain/persistence-postgres')
def sha(b):return hashlib.sha256(b).hexdigest()
def file_sha(p):return sha(Path(p).read_bytes())
def git(*args):return subprocess.check_output(['git',*args])
def paths(b):return {p for p in b.decode().split('\0') if p}
def require(ok,msg):
    if not ok:raise RuntimeError(msg)
def external_allowed(p):return p in ('README.md','.github/workflows/ci.yml') or p.startswith(('infra/scripts/','experiments/'))
def changed():return paths(git('diff','--name-only','-z'))|paths(git('ls-files','--others','--exclude-standard','-z'))
def load(expected=None):
    if expected:require(file_sha(MANIFEST)==expected,'Manifest distinto del entregado')
    m=json.loads(MANIFEST.read_text());require(m['increment']==INC,'Incremento distinto');return m
def deliverables(m):return {**m['new_files_sha256'],str(MANIFEST):file_sha(MANIFEST)}
def base(m):
    head=git('rev-parse','HEAD').decode().strip()
    require(git('rev-parse','HEAD^').decode().strip()==m['d3_expected_parent'],'HEAD no es el cierre inmediato de D3')
    require(git('log','-1','--format=%s').decode().strip()==m['d3_expected_subject'],'Commit D3 distinto')
    require(file_sha(BASE_MANIFEST)==m['d3_manifest_sha256'],'Manifest D3 distinto')
    old=json.loads(BASE_MANIFEST.read_text());s=json.loads(BASE.read_text())
    require(s['increment']=='GF-CORE-08D3' and s['status']=='ACCUMULATED_LIMITS_LOCAL_VALIDATED' and s['full_08d3_completed'],'D3 no aceptado')
    require(s['base_commit']==m['d3_expected_parent'] and s['manifest_sha256']==m['d3_manifest_sha256'] and s['delta_sha256']==m['d3_delta_sha256'],'Identidad D3 distinta')
    require(s['cumulative_distinct_tests_accredited']==494 and s['cumulative_sql_control_groups_accredited']==25,'Acumulado D3 distinto')
    require(s['total_local_tests_executed']==29 and s['new_node_tests']==8,'Campaña D3 distinta')
    require(set(s['logs'])==set(m['d3_logs']),'Logs D3 distintos')
    for name,(p,rc) in m['d3_logs'].items():
        x=s['logs'][name];require(x['path']==p and x['exit_code']==rc and file_sha(p)==x['sha256'],f'Log D3 distinto: {name}')
    expected={**old['new_files_sha256'],**old['replaced_files_after_sha256'],str(BASE_MANIFEST):file_sha(BASE_MANIFEST),str(BASE):file_sha(BASE),**{v['path']:v['sha256'] for v in s['logs'].values()}}
    require(len(expected)==23,'Cantidad D3 distinta')
    require(paths(git('diff-tree','--no-commit-id','--name-only','-r','-z','HEAD'))==set(expected),'Inventario del commit D3 distinto')
    for p,h in expected.items():require(sha(git('show',f'HEAD:{p}'))==h and file_sha(p)==h,f'Bytes D3 distintos: {p}')
    print('PASS cierre D3: 23/23',head)
    print('SHA-256 resumen D3:',file_sha(BASE))
    return head,s
def campaign_files(name):
    pat=re.compile(rf'{re.escape(INC)}-{re.escape(name)}-\d{{8}}T\d{{6}}Z\.txt')
    return sorted(p for p in RUNS.glob(f'{INC}-{name}-*.txt') if pat.fullmatch(p.name))
def verify(m,evidence=()):
    require(not git('diff','--cached','--name-only'),'Index no vacío');require(not SUMMARY.exists(),'Resumen D4 ya existe')
    head,s=base(m)
    for group in ('base_files_sha256','base_manifests_sha256','local_evidence_sha256_from_report','new_files_sha256'):
        for p,h in m[group].items():require(file_sha(p)==h,f'Huella distinta: {p}')
        print(f'PASS {group}: {len(m[group])}')
    for p in m['verify_logs_from_summaries']:
        for x in json.loads(Path(p).read_text())['logs'].values():require(file_sha(x['path'])==x['sha256'],f'Evidencia distinta: {x["path"]}')
    expected=set(deliverables(m));require(expected<=paths(git('ls-files','--others','--exclude-standard','-z')),'Faltan archivos nuevos')
    external=changed()-expected-set(evidence);require(all(external_allowed(p) for p in external),f'Cambios no clasificados: {sorted(external)}')
    require(file_sha(PACKAGE/'pnpm-lock.yaml')==m['base_lockfile_sha256'] and file_sha('off-chain/frontend-vue/pnpm-lock.yaml')==m['base_vue_lockfile_sha256'],'Lockfiles distintos')
    print('PASS inventario externo delimitado:',len(external));print('PASS integridad',INC)
    return head,s,external
def run(m,name):
    require(name in m['expected_tests'],'Campaña desconocida');require(not campaign_files(name),'Ya existe log; preservar y revisar antes de repetir')
    require(not git('diff','--cached','--name-only') and not SUMMARY.exists(),'Cierre iniciado');base(m)
    test=PACKAGE/'tests'/f'{name}.test.mjs';require(file_sha(test)==m['new_files_sha256'][str(test)],'Prueba distinta')
    for p,h in m['new_files_sha256'].items():require(file_sha(p)==h,f'Delta modificado: {p}')
    stamp=datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ');log=RUNS/f'{INC}-{name}-{stamp}.txt';print('CAMPAÑA:',name,flush=True)
    with log.open('xb') as f:
        proc=subprocess.Popen(['node','--test','--test-reporter=spec',f'tests/{name}.test.mjs'],cwd=PACKAGE,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
        for line in iter(proc.stdout.readline,b''):
            f.write(line);f.flush();sys.stdout.buffer.write(line);sys.stdout.buffer.flush()
        rc=proc.wait();marker=f'EXIT_CODE={rc}\n'.encode();f.write(marker);sys.stdout.buffer.write(marker);sys.stdout.buffer.flush()
    print('LOG='+str(log));return rc
def accept(m,delta_sha):
    require(re.fullmatch('[a-f0-9]{64}',delta_sha) is not None,'SHA delta inválido')
    logs={};results={};wire=[];inflight=None
    for name,expected in m['expected_tests'].items():
        files=campaign_files(name);require(len(files)==1,f'Log no inequívoco: {name}');p=files[0];text=p.read_text();lines=text.splitlines();n=len(expected)
        require(re.findall(r'^EXIT_CODE=(\d+)$',text,re.M)==['0'] and text.rstrip().endswith('EXIT_CODE=0'),f'Fallo: {name}')
        actual=re.findall(r'^✔ (.+) \([\d.]+ms\)$',text,re.M);require(actual==expected,f'Pruebas distintas: {name}')
        for k,v in {'tests':n,'pass':n,'fail':0,'cancelled':0,'skipped':0,'todo':0,'suites':0}.items():require(re.findall(rf'^ℹ {k} (\d+)$',text,re.M)==[str(v)],f'Contador distinto: {name} {k}')
        d=re.findall(r'^ℹ duration_ms ([\d.]+)$',text,re.M);require(len(d)==1,'Duración ausente')
        if name=='durable-recovery-postgres':
            found=re.findall(r'^D4_WIRE (COMMIT_NOT_FORWARDED|COMMIT_CONFIRMED_RESPONSE_WITHHELD) backend=(\d+) discarded=true attempts=1$',text,re.M)
            require([x[0] for x in found]==['COMMIT_NOT_FORWARDED','COMMIT_CONFIRMED_RESPONSE_WITHHELD','COMMIT_CONFIRMED_RESPONSE_WITHHELD'],'Interrupciones TCP no acreditadas')
            wire=[{'observation':a,'backend':int(b),'discarded':True,'attempts':1} for a,b in found]
            waits=re.findall(r'^D4_INFLIGHT missing_receipt=true waiter=(\d+) holder=(\d+) effects=1$',text,re.M);require(len(waits)==1 and waits[0][0]!=waits[0][1],'Espera real no acreditada');inflight=dict(zip(('waiter','holder'),map(int,waits[0])))
            for marker in ('D4_NEW_PROCESS exact_archive=true original_receipt=true later_head_preserved=true','D4_LOCK_TIMEOUT sqlstate=55P03 receipt_absent=true explicit_retry=true','PASS D4 fixtures eliminados y ausencia verificada'):require(lines.count(marker)==1,f'Marcador ausente: {marker}')
        logs[name]={'path':str(p),'sha256':file_sha(p),'exit_code':0};results[name]={'passed':n,'expected':n,'names':actual,'duration_ms':float(d[0]),'failed':0,'skipped':0,'cancelled':0};print('PASS log',name)
    require(sum(x['passed'] for x in results.values())==7,'Cantidad D4 distinta');head,prev,external=verify(m,(x['path'] for x in logs.values()));external_hashes={p:file_sha(p) for p in external}
    summary={**prev,'increment':INC,'status':'DURABLE_RECOVERY_LOCAL_VALIDATED','accepted_at_utc':datetime.now(timezone.utc).isoformat(),'base_commit':head,'base_summary_sha256':file_sha(BASE),'manifest_sha256':file_sha(MANIFEST),'delta_sha256':delta_sha,
        **{k:m[k] for k in ('base_files_sha256','base_manifests_sha256','base_lockfile_sha256','base_vue_lockfile_sha256','new_files_sha256','replaced_files_before_sha256','replaced_files_after_sha256','deleted_files')},'local_evidence_sha256':m['local_evidence_sha256_from_report'],'previous_distinct_tests_accredited':494,'new_node_tests':7,'new_unit_tests':2,'new_postgres_integration_tests':5,'regression_tests_reexecuted':0,'total_local_tests_executed':7,'cumulative_distinct_tests_accredited':501,'new_sql_control_groups_accredited':0,'cumulative_sql_control_groups_accredited':25,'full_historical_regression_reexecuted':False,'logs':logs,'test_results':results,'independent_validation':m['independent'],
        'recovery':{'wire_observations':wire,'commit_not_sent_no_effect_validated':True,'commit_confirmed_response_lost_validated':True,'actual_tcp_disconnect_validated':True,'new_process_exact_archive_validated':True,'rejected_receipt_reconciled':True,'absence_during_inflight_not_rollback':True,'same_key_lock_observed':inflight,'lock_timeout_no_receipt_validated':True,'explicit_same_key_retry_validated':True,'revocation_preserved':True,'automatic_retry':False,'server_crash_recovery_validated':False,'storage_failure_validated':False,'external_financial_exactly_once':False},
        'transaction_context':{**prev['transaction_context'],'actual_connection_loss_validated':True,'durable_receipt_reconciliation_validated':True},'technical_audit':{**prev['technical_audit'],'d4_additional_client_roundtrips':0,'d4_operational_code_changed':False,'d4_new_tables':0,'d4_new_indexes':0,'d4_new_dependencies':0,'d4_new_operational_locks':0,'latency_p95_measured':False,'latency_p99_measured':False},'migration':{**prev['migration'],'new_migration_added':False},'external_work_preserved_at_close':sorted(external),'full_08d4_completed':True,'gate_c_repository_validated':True,'gate_e_completed':False,'production_ready':False,'financial_execution':False,'application_writes_exposed':False,'next_increment':'GF-CORE-08D5'}
    expected={**deliverables(m),**{x['path']:x['sha256'] for x in logs.values()}};require(changed()==set(expected)|external,'Inventario cambió')
    with SUMMARY.open('x',encoding='utf-8') as f:f.write(json.dumps(summary,indent=2,ensure_ascii=False)+'\n')
    expected[str(SUMMARY)]=file_sha(SUMMARY);require(len(expected)==10,'Cantidad de archivos distinta')
    subprocess.run(['git','add','--',*sorted(expected)],check=True);require(paths(git('diff','--cached','--name-only','-z'))==set(expected),'Staging distinto')
    for p,h in expected.items():require(sha(git('show',f':{p}'))==h and file_sha(p)==h,f'Bytes distintos: {p}')
    for p,h in external_hashes.items():require(file_sha(p)==h,f'Trabajo externo modificado: {p}')
    subprocess.run(['git','diff','--cached','--check'],check=True)
    print('PASS staging exacto e integridad: 10/10');print('PASS trabajos externos preservados:',len(external));print('Pruebas distintas acreditadas: 501');print('Grupos SQL acreditados: 25');print('SHA-256 resumen:',file_sha(SUMMARY));print('NEXT_INCREMENT=GF-CORE-08D5');return 0
def main():
    args=sys.argv[1:]
    if len(args)==2 and args[0]=='verify':verify(load(args[1]));return 0
    if len(args)==2 and args[0]=='run':return run(load(),args[1])
    if len(args)==3 and args[0]=='accept':return accept(load(args[1]),args[2])
    raise RuntimeError('Uso: verify <sha-manifest> | run <campaña> | accept <sha-manifest> <sha-delta>')
if __name__=='__main__':
    try:
        rc=main()
        if len(sys.argv)<2 or sys.argv[1]!='run':print(f'EXIT_CODE={rc}')
    except Exception as e:
        print(f'FAIL: {e}',file=sys.stderr);print('EXIT_CODE=1');rc=1
    sys.exit(rc)
