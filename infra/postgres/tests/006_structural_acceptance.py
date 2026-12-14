#!/usr/bin/env python3
"""Cierre D2: verify, run <campaña>, accept. Nunca ejecuta commit/push."""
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
INC = 'GF-CORE-08D2'
MANIFEST = Path(f'spec/{INC}-manifest.json')
RUNS = Path('spec/acceptance/runs')
SUMMARY = RUNS / f'{INC}-local-summary.json'
BASE = RUNS / 'GF-CORE-08D1C4-local-summary.json'
MIGRATION = Path('infra/postgres/migrations/006_lab_structural_integrity.sql')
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
    return sorted(RUNS.glob(f'{INC}-{name}-*.txt'))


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
    require(previous['cumulative_distinct_tests_accredited'] == 478 and previous['cumulative_sql_control_groups_accredited'] == 25, 'Acumulado base distinto')
    require(file_sha(PACKAGE / 'pnpm-lock.yaml') == m['base_lockfile_sha256'], 'Lockfile PostgreSQL distinto')
    require(file_sha('off-chain/frontend-vue/pnpm-lock.yaml') == m['base_vue_lockfile_sha256'], 'Lockfile Vue distinto')
    require(m['deleted_files'] == [], 'Borrados inesperados')
    expected = set(deliverables(m))
    modified = paths(git('diff', '--name-only', '-z'))
    untracked = paths(git('ls-files', '--others', '--exclude-standard', '-z'))
    require(set(m['replaced_files_after_sha256']) <= modified, 'Faltan reemplazos')
    require({*m['new_files_sha256'], str(MANIFEST)} <= untracked, 'Faltan archivos nuevos')
    external = changed() - expected - set(evidence)
    require(all(allowed_external(p) for p in external), f'Cambios externos no clasificados: {sorted(external)}')
    print('PASS inventario externo delimitado:', len(external))
    print('PASS integridad GF-CORE-08D2')
    return previous, external


def run(m, name):
    require(name == 'migration' or name in m['expected_tests'], 'Campaña desconocida')
    require(not campaign_files(name), 'Existe un log de esta campaña; revisar antes de repetir')
    require(not git('diff', '--cached', '--name-only'), 'Index no vacío')
    require(not SUMMARY.exists(), 'Incremento ya aceptado')
    if name == 'migration':
        require(file_sha(MIGRATION) == m['migration_sha256'], 'Migración distinta')
        cmd = ['docker','exec','-i','grantflow-postgres','psql','-X','-v','ON_ERROR_STOP=1','-P','pager=off','-U','gf_admin','-d','grantflow_lab','-v',f'migration_sha={m["migration_sha256"]}']
        cwd = ROOT
        source = MIGRATION.open('rb')
    else:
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
    logs, results = {}, {}
    cleanup = {
        'structural-integrity-postgres':'PASS D2 fixtures eliminados y ausencia verificada',
        'writer-postgres':'PASS fixtures escritores retirados de ambos workspaces',
        'catalogue-write-postgres':'PASS fixtures catalogo retirados de ambos workspaces',
        'reader-postgres':'PASS fixtures retirados de ambos workspaces',
        'authorized-writer-postgres':'PASS C3B fixtures eliminados y ausencia verificada',
        'domain-rls-postgres':'PASS C3C fixtures eliminados y ausencia verificada',
    }
    lock = None
    initplan = None
    for name in ('migration', *m['expected_tests']):
        files = campaign_files(name)
        require(len(files) == 1, f'Se requiere un log inequívoco: {name}')
        path = files[0]
        require(re.fullmatch(rf'{INC}-{name}-\d{{8}}T\d{{6}}Z\.txt',path.name), f'Nombre inválido: {path}')
        text = path.read_text()
        lines = text.splitlines()
        require(re.findall(r'^EXIT_CODE=(\d+)$',text,re.M) == ['0'] and text.rstrip().endswith('EXIT_CODE=0'), f'Campaña no exitosa: {name}')
        if name == 'migration':
            for marker, count in {'BEGIN':1,'CREATE FUNCTION':4,'CREATE TRIGGER':4,'ALTER TABLE':1,'INSERT 0 1':1,'COMMIT':1,'PASS migracion 006 aplicada':1}.items():
                require(lines.count(marker) == count, f'Migración sin marcador: {marker}')
            require(lines.index('COMMIT') < lines.index('PASS migracion 006 aplicada'), 'Orden de confirmación incorrecto')
        else:
            expected = m['expected_tests'][name]
            actual = re.findall(r'^✔ (.+) \([\d.]+ms\)$',text,re.M)
            require(actual == expected, f'Pruebas distintas: {name}')
            n = len(expected)
            for marker, value in {'tests':n,'pass':n,'suites':0,'fail':0,'cancelled':0,'skipped':0,'todo':0}.items():
                require(re.findall(rf'^ℹ {marker} (\d+)$',text,re.M) == [str(value)], f'Resultado inválido: {name} {marker}')
            durations = re.findall(r'^ℹ duration_ms ([\d.]+)$',text,re.M)
            require(len(durations) == 1, f'Duración ausente: {name}')
            require(lines.count(cleanup[name]) == 1, f'Limpieza no acreditada: {name}')
            results[name] = {'passed':n,'expected':n,'names':actual,'duration_ms':float(durations[0]),'failed':0,'skipped':0,'cancelled':0}
            if name == 'authorized-writer-postgres':
                observed = re.findall(r'^LOCK_OBSERVED waiter=(\d+) holder=(\d+)$',text,re.M)
                require(len(observed)==1 and observed[0][0]!=observed[0][1], 'Bloqueo de revocación no acreditado')
                lock = dict(zip(('waiter','holder'),map(int,observed[0])))
            if name == 'domain-rls-postgres':
                observed = re.findall(r'^RLS_INITPLAN (.+)$',text,re.M)
                require(len(observed)==1,'InitPlan no acreditado')
                initplan = json.loads(observed[0])
                require(initplan and all(x['loops']<=1 for x in initplan) and any(x['loops']==1 for x in initplan),'InitPlan inesperado')
        logs[name] = {'path':str(path),'sha256':file_sha(path),'exit_code':0}
        print('PASS log',name)
    total = sum(x['passed'] for x in results.values())
    new = results['structural-integrity-postgres']['passed']
    require(total==43 and new==8 and total-new==35,'Acumulado local incorrecto')
    previous, external = verify(m, (x['path'] for x in logs.values()))
    external_hashes = {p:file_sha(p) for p in external}
    summary = {
        **previous,
        'increment':INC,'status':'STRUCTURAL_INTEGRITY_LOCAL_VALIDATED',
        'accepted_at_utc':datetime.now(timezone.utc).isoformat(),
        'base_commit':m['base_commit'],'base_summary_sha256':m['base_summary_sha256'],'manifest_sha256':file_sha(MANIFEST),'delta_sha256':delta_sha,
        **{k:m[k] for k in ('base_files_sha256','base_manifests_sha256','base_lockfile_sha256','base_vue_lockfile_sha256','new_files_sha256','replaced_files_before_sha256','replaced_files_after_sha256','deleted_files')},
        'local_evidence_sha256':m['local_evidence_sha256_from_report'],
        'previous_distinct_tests_accredited':478,'new_node_tests':8,'new_unit_tests':0,'new_postgres_integration_tests':8,'regression_tests_reexecuted':35,'total_local_tests_executed':43,'cumulative_distinct_tests_accredited':486,
        'historical_sql_control_groups':5,'new_sql_control_groups_accredited':0,'cumulative_sql_control_groups_accredited':25,'full_historical_regression_reexecuted':False,
        'test_results':results,'logs':logs,'independent_validation':m['independent'],
        'migration':{'version':6,'path':str(MIGRATION),'sha256':m['migration_sha256'],'status':'COMMITTED','previous_migrations_modified':False,'fresh_installation_retested':False},
        'fresh_installation_validated_through_version':5,'fresh_installation_validated':False,
        'domain_rls':{**previous['domain_rls'],'initplan_observed':initplan},
        'concurrency':{**previous['concurrency'],'writer_lock_observation':lock},
        'structural_integrity':{'validated':True,'selected_chain_continuity':True,'genesis_snapshot_identity':True,'parent_selected_prefix_fk':True,'no_unpublished_steps':True,'revision_monotonic':True,'retirement_irreversible':True,'retirement_view_immutable':True,'capabilities_separated':True,'atomic_step_view_publication':True,'trusted_admin_excluded':True,'arbitrary_sql_economic_semantics_validated':False,'all_prior_histories_replayed':False,'receipt_authenticity_against_raw_writer_validated':False},
        'technical_audit':{**previous['technical_audit'],'d2_client_roundtrips_added':0,'d2_functions':4,'d2_triggers':4,'d2_foreign_keys':1,'d2_new_tables':0,'d2_new_indexes':0,'d2_statement_batch_checks':True,'d2_full_query_plans_measured':False,'latency_p95_measured':False,'latency_p99_measured':False},
        'external_work_preserved_at_close':sorted(external),
        'full_08d2_completed':True,'gate_e_completed':False,'production_ready':False,'financial_execution':False,'application_writes_exposed':False,'next_increment':'GF-CORE-08D3',
    }
    expected = {**deliverables(m),**{x['path']:x['sha256'] for x in logs.values()}}
    require(changed()==set(expected)|external,'Inventario cambió durante aceptación')
    with SUMMARY.open('x',encoding='utf-8') as f:
        f.write(json.dumps(summary,ensure_ascii=False,indent=2)+'\n')
    expected[str(SUMMARY)]=file_sha(SUMMARY)
    subprocess.run(['git','add','--',*sorted(expected)],check=True)
    require(paths(git('diff','--cached','--name-only','-z'))==set(expected),'Staging distinto')
    for path,digest in expected.items():
        require(sha(git('show',f':{path}'))==digest and file_sha(path)==digest,f'Bytes distintos: {path}')
    for path,digest in external_hashes.items():
        require(file_sha(path)==digest,f'Trabajo externo modificado: {path}')
    migration_log=logs['migration']['path']
    subprocess.run(['git','diff','--cached','--check','--','.',f':(exclude){migration_log}'],check=True)
    check=subprocess.run(['git','diff','--cached','--check'],capture_output=True,text=True)
    require(check.returncode in (0,2) and not check.stderr,'Error whitespace')
    for line in check.stdout.splitlines():
        if line.startswith('+'):
            continue
        match=re.fullmatch(r'(.+):(\d+): trailing whitespace\.',line)
        require(match is not None and match[1]==migration_log,f'Whitespace no documental: {line}')
        print('EXCEPCION DOCUMENTAL:',line)
    print(f'PASS staging exacto e integridad: {len(expected)}/{len(expected)}')
    print('PASS trabajos externos preservados:',len(external))
    print('Pruebas distintas acreditadas: 486')
    print('Grupos SQL acreditados: 25')
    print('SHA-256 resumen:',file_sha(SUMMARY))
    print('NEXT_INCREMENT=GF-CORE-08D3')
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
