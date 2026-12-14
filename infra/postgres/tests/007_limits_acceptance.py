#!/usr/bin/env python3
"""Cierre D3: verify, run <campaña>, accept. Nunca ejecuta commit/push."""
import hashlib
import json
import os
import re
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
os.chdir(ROOT)
INC = 'GF-CORE-08D3'
MANIFEST = Path(f'spec/{INC}-manifest.json')
RUNS = Path('spec/acceptance/runs')
SUMMARY = RUNS / f'{INC}-local-summary.json'
BASE = RUNS / 'GF-CORE-08D2-local-summary.json'
PACKAGE = Path('off-chain/persistence-postgres')


def sha(data):
    return hashlib.sha256(data).hexdigest()


def file_sha(path):
    return sha(Path(path).read_bytes())


def git(*args):
    return subprocess.check_output(['git', *args])


def paths(data):
    return {p for p in data.decode().split('\0') if p}


def require(ok, detail):
    if not ok:
        raise RuntimeError(detail)


def load(expected_sha=None):
    if expected_sha is not None:
        require(file_sha(MANIFEST) == expected_sha, 'Manifest distinto del entregado')
    m = json.loads(MANIFEST.read_text())
    require(m['increment'] == INC, 'Incremento incorrecto')
    require(git('rev-parse', 'HEAD').decode().strip() == m['base_commit'], 'HEAD incorrecto')
    return m


def changed():
    return paths(git('diff', '--name-only', '-z')) | paths(git('ls-files', '--others', '--exclude-standard', '-z'))


def allowed_external(p):
    return p in ('README.md', '.github/workflows/ci.yml') or p.startswith(('experiments/', 'infra/scripts/'))


def deliverables(m):
    return {**m['new_files_sha256'], **m['replaced_files_after_sha256'], str(MANIFEST): file_sha(MANIFEST)}


def campaign_files(name):
    pattern=re.compile(rf'{re.escape(INC)}-{re.escape(name)}-\d{{8}}T\d{{6}}Z\.txt')
    return sorted(p for p in RUNS.glob(f'{INC}-{name}-*.txt') if pattern.fullmatch(p.name))


def original_runs(m):
    records={}
    for name, path in m['fix01']['original_runs'].items():
        text=Path(path).read_text();lines=text.splitlines()
        rc=1 if name=='writer-postgres' else 0
        require(re.findall(r'^EXIT_CODE=(\d+)$',text,re.M)==[str(rc)] and text.rstrip().endswith(f'EXIT_CODE={rc}'),f'Log original distinto: {name}')
        expected=m['expected_tests'][name]
        passed=re.findall(r'^✔ (.+) \([\d.]+ms\)$',text,re.M)
        require(passed==(expected[:-1] if rc else expected),f'Pruebas originales distintas: {name}')
        for label,value in {'tests':len(expected),'pass':len(expected)-rc,'fail':rc,'skipped':0,'cancelled':0,'todo':0,'suites':0}.items():
            require(re.findall(rf'^ℹ {label} (\d+)$',text,re.M)==[str(value)],f'Contador original distinto: {name} {label}')
        if rc:
            require("code: '23505'" in text and 'event_node_workspace_id_origin_id_head_position_key' in text and 'PASS fixtures escritores retirados de ambos workspaces' in lines,'Fallo original no acreditado')
        records[name]={'path':path,'sha256':file_sha(path),'exit_code':rc,'superseded':name in m['fix01']['rerun']}
    return records


def active_campaign_files(m,name):
    old=m['fix01']['original_runs'].get(name)
    return [p for p in campaign_files(name) if not (name in m['fix01']['rerun'] and str(p)==old)]


def verify(m, evidence=()):
    require(not git('diff', '--cached', '--name-only'), 'Index no vacío')
    require(not SUMMARY.exists(), 'Resumen ya existe; no sobrescribir')
    for group in ('base_files_sha256', 'base_manifests_sha256', 'local_evidence_sha256_from_report', 'new_files_sha256', 'replaced_files_after_sha256'):
        for p, digest in m[group].items():
            require(file_sha(p) == digest, f'Huella distinta: {p}')
        print(f'PASS {group}: {len(m[group])}')
    for p, digest in m['replaced_files_before_sha256'].items():
        require(sha(git('show', f'HEAD:{p}')) == digest, f'Original distinto: {p}')
    for p in m['verify_logs_from_summaries']:
        for log in json.loads(Path(p).read_text())['logs'].values():
            require(file_sha(log['path']) == log['sha256'], f'Evidencia distinta: {log["path"]}')
    require(file_sha(BASE) == m['base_summary_sha256'], 'Resumen base distinto')
    previous = json.loads(BASE.read_text())
    require(previous['cumulative_distinct_tests_accredited'] == 486 and previous['cumulative_sql_control_groups_accredited'] == 25, 'Acumulado base distinto')
    require(file_sha(PACKAGE / 'pnpm-lock.yaml') == m['base_lockfile_sha256'], 'Lockfile PostgreSQL distinto')
    require(file_sha('off-chain/frontend-vue/pnpm-lock.yaml') == m['base_vue_lockfile_sha256'], 'Lockfile Vue distinto')
    require(m['deleted_files'] == [], 'Borrados inesperados')
    expected = set(deliverables(m))
    modified = paths(git('diff', '--name-only', '-z'))
    untracked = paths(git('ls-files', '--others', '--exclude-standard', '-z'))
    require(set(m['replaced_files_after_sha256']) <= modified, 'Faltan reemplazos')
    require({*m['new_files_sha256'], str(MANIFEST)} <= untracked, 'Faltan archivos nuevos')
    original = original_runs(m)
    external = changed() - expected - set(evidence) - {x['path'] for x in original.values()}
    require(all(allowed_external(p) for p in external), f'Cambios externos no clasificados: {sorted(external)}')
    print('PASS inventario externo delimitado:', len(external))
    print('PASS integridad GF-CORE-08D3')
    return previous, external


def run(m, name):
    require(name in m['expected_tests'], 'Campaña desconocida')
    require(not active_campaign_files(m,name), 'Existe un log vigente de esta campaña; revisar antes de repetir')
    original_runs(m)
    require(not git('diff', '--cached', '--name-only'), 'Index no vacío')
    require(not SUMMARY.exists(), 'Incremento ya aceptado')
    test = PACKAGE / 'tests' / f'{name}.test.mjs'
    expected = m['new_files_sha256'].get(str(test)) or m['replaced_files_after_sha256'].get(str(test)) or m['base_files_sha256'].get(str(test))
    require(expected is not None and file_sha(test) == expected, 'Prueba distinta')
    cmd = ['node','--test','--test-reporter=spec',f'tests/{name}.test.mjs']
    cwd = ROOT / PACKAGE
    source = None
    stamp = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')
    log = RUNS / f'{INC}-{name}-{stamp}.txt'
    print('CAMPAÑA:', name, flush=True)
    try:
        with log.open('xb') as f:
            p = subprocess.Popen(cmd,cwd=cwd,stdin=source,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
            for line in iter(p.stdout.readline,b''):
                f.write(line); f.flush()
                sys.stdout.buffer.write(line); sys.stdout.buffer.flush()
            rc = p.wait()
            marker = f'EXIT_CODE={rc}\n'.encode()
            f.write(marker)
            sys.stdout.buffer.write(marker); sys.stdout.buffer.flush()
    finally:
        if source is not None:
            source.close()
    print(f'LOG={log}')
    return rc


def accept(m, delta_sha):
    require(re.fullmatch(r'[0-9a-f]{64}',delta_sha) is not None, 'SHA delta inválido')
    logs, results, boundaries = {}, {}, {}
    cleanup = {
        'limits-postgres':'PASS D3 fixtures eliminados y ausencia verificada',
        'reader-postgres':'PASS fixtures retirados de ambos workspaces',
        'writer-postgres':'PASS fixtures escritores retirados de ambos workspaces',
        'catalogue-write-postgres':'PASS fixtures catalogo retirados de ambos workspaces',
    }
    for name, expected in m['expected_tests'].items():
        files = active_campaign_files(m,name)
        require(len(files)==1,f'Se requiere un log inequívoco: {name}')
        path=files[0]
        require(re.fullmatch(rf'{INC}-{name}-\d{{8}}T\d{{6}}Z\.txt',path.name),f'Nombre inválido: {path}')
        text=path.read_text();lines=text.splitlines()
        require(re.findall(r'^EXIT_CODE=(\d+)$',text,re.M)==['0'] and text.rstrip().endswith('EXIT_CODE=0'),f'Campaña no exitosa: {name}')
        actual=re.findall(r'^✔ (.+) \([\d.]+ms\)$',text,re.M)
        require(actual==expected,f'Pruebas distintas: {name}')
        n=len(expected)
        for marker,value in {'tests':n,'pass':n,'suites':0,'fail':0,'cancelled':0,'skipped':0,'todo':0}.items():
            require(re.findall(rf'^ℹ {marker} (\d+)$',text,re.M)==[str(value)],f'Resultado inválido: {name} {marker}')
        durations=re.findall(r'^ℹ duration_ms ([\d.]+)$',text,re.M)
        require(len(durations)==1,f'Duración ausente: {name}')
        if name in cleanup:
            require(lines.count(cleanup[name])==1,f'Limpieza no acreditada: {name}')
        if name=='writer-postgres':
            require(lines.count('D3_FIX01_CONCURRENT_EVENT_INSERTS clients=2')==1,'Barrera de concurrencia no acreditada')
        if name in ('limits','limits-postgres'):
            count=re.findall(r'^D3_COUNT_BOUNDARY operations=(\d+) bytes=(\d+)$',text,re.M)
            byte=re.findall(r'^D3_BYTE_BOUNDARY operations=(\d+) archive_bytes=(\d+) budget=(\d+) next_budget=(\d+)$',text,re.M)
            require(len(count)==len(byte)==1,f'Frontera no acreditada: {name}')
            c,cb=map(int,count[0]);ops,size,budget,next_budget=map(int,byte[0])
            require(c==2048 and 0<cb<=16777216 and 0<ops<2048 and 16777216*97<=size*100<=16777216*100 and size<=budget<=16777216-8192<next_budget,'Límites incoherentes')
            boundaries[name]={'operation_count':c,'operation_archive_bytes':cb,'byte_boundary_operations':ops,'archive_bytes':size,'budget':budget,'next_budget':next_budget}
            require(boundaries[name]==m['expected_boundaries'],'Fronteras distintas de evidencia independiente')
            if name=='limits-postgres':
                require(lines.count('D3_WITHHELD_PAYLOAD rows=3 operation_bytes=0 budget_charge=16778240')==1,'Supresión SQL no acreditada')
        results[name]={'passed':n,'expected':n,'names':actual,'duration_ms':float(durations[0]),'failed':0,'skipped':0,'cancelled':0}
        logs[name]={'path':str(path),'sha256':file_sha(path),'exit_code':0}
        print('PASS log',name)
    total=sum(x['passed'] for x in results.values());new=results['limits']['passed']+results['limits-postgres']['passed']
    require(total==29 and new==8 and total-new==21,'Acumulado local incorrecto')
    originals=original_runs(m)
    previous,external=verify(m,(x['path'] for x in logs.values()))
    external_hashes={p:file_sha(p) for p in external}
    summary={
        **previous,
        'increment':INC,'status':'ACCUMULATED_LIMITS_LOCAL_VALIDATED',
        'accepted_at_utc':datetime.now(timezone.utc).isoformat(),
        'base_commit':m['base_commit'],'base_summary_sha256':m['base_summary_sha256'],'manifest_sha256':file_sha(MANIFEST),'delta_sha256':delta_sha,
        **{k:m[k] for k in ('base_files_sha256','base_manifests_sha256','base_lockfile_sha256','base_vue_lockfile_sha256','new_files_sha256','replaced_files_before_sha256','replaced_files_after_sha256','deleted_files')},
        'local_evidence_sha256':m['local_evidence_sha256_from_report'],
        'previous_distinct_tests_accredited':486,'new_node_tests':8,'new_unit_tests':4,'new_postgres_integration_tests':4,'regression_tests_reexecuted':21,'total_local_tests_executed':29,'cumulative_distinct_tests_accredited':494,
        'historical_sql_control_groups':5,'new_sql_control_groups_accredited':0,'cumulative_sql_control_groups_accredited':25,'full_historical_regression_reexecuted':False,
        'test_results':results,'logs':{**logs,**{'original-'+n:r for n,r in originals.items() if r['superseded']}},'independent_validation':m['independent'],
        'deduplication_fix':{**m['fix01'],'original_runs_evidence':originals,'concurrent_successor_validated':True,'exact_node_reuse_required':True,'global_lock_added':False},
        'migration':{**previous['migration'],'new_migration_added':False},
        'limits':{'validated':True,'scope':'Authorized laboratory repository, CORE-06 v1','limits_unchanged':True,'boundaries':boundaries,'operation_limit_append_validated':True,'byte_boundary_import_and_fork_validated':True,'deterministic_rejected_receipt_atomic':True,'oversize_transport_no_receipt':True,'stored_payload_withheld_by_sql':True,'full_archive_and_view_replay_validated':True,'raw_sql_write_semantic_limit_enforced':False,'workspace_storage_quota_implemented':False},
        'technical_audit':{**previous['technical_audit'],'d3_additional_client_roundtrips':0,'d3_new_tables':0,'d3_new_indexes':0,'d3_new_dependencies':0,'d3_restore_aggregate_bound_validated':True,'d3_timeout_changed':False,'latency_p95_measured':False,'latency_p99_measured':False},
        'external_work_preserved_at_close':sorted(external),
        'full_08d3_completed':True,'gate_d_repository_validated':True,'gate_e_completed':False,'production_ready':False,'financial_execution':False,'application_writes_exposed':False,'next_increment':'GF-CORE-08D4',
    }
    expected={**deliverables(m),**{x['path']:x['sha256'] for x in logs.values()},**{x['path']:x['sha256'] for x in originals.values()}}
    require(changed()==set(expected)|external,'Inventario cambió durante aceptación')
    with SUMMARY.open('x',encoding='utf-8') as f:
        f.write(json.dumps(summary,ensure_ascii=False,indent=2)+'\n')
    expected[str(SUMMARY)]=file_sha(SUMMARY)
    require(len(expected)==14+len(m['fix01']['additional_deliverables'])+len(m['fix01']['rerun']),'Cantidad de archivos distinta')
    subprocess.run(['git','add','--',*sorted(expected)],check=True)
    require(paths(git('diff','--cached','--name-only','-z'))==set(expected),'Staging distinto')
    for path,digest in expected.items():
        require(sha(git('show',f':{path}'))==digest and file_sha(path)==digest,f'Bytes distintos: {path}')
    for path,digest in external_hashes.items():
        require(file_sha(path)==digest,f'Trabajo externo modificado: {path}')
    subprocess.run(['git','diff','--cached','--check'],check=True)
    print(f'PASS staging exacto e integridad: {len(expected)}/{len(expected)}')
    print('PASS trabajos externos preservados:',len(external))
    print('Pruebas distintas acreditadas: 494')
    print('Grupos SQL acreditados: 25')
    print('SHA-256 resumen:',file_sha(SUMMARY))
    print('NEXT_INCREMENT=GF-CORE-08D4')
    return 0


def main():
    args=sys.argv[1:]
    if len(args)==2 and args[0]=='verify':
        verify(load(args[1]));return 0
    if len(args)==2 and args[0]=='run':
        return run(load(),args[1])
    if len(args)==3 and args[0]=='accept':
        return accept(load(args[1]),args[2])
    raise RuntimeError('Uso: verify <sha-manifest> | run <campaña> | accept <sha-manifest> <sha-delta>')


if __name__=='__main__':
    try:
        rc=main()
        # Los logs de run incluyen su marcador original.
        if len(sys.argv)<2 or sys.argv[1]!='run':
            print(f'EXIT_CODE={rc}')
    except Exception as e:
        print(f'FAIL: {e}',file=sys.stderr)
        rc=1
        print('EXIT_CODE=1')
    sys.exit(rc)
