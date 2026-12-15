#!/usr/bin/env python3
"""Verificación y ejecución de E1. No acepta ni hace staging hasta revisión de resultados."""
import hashlib,json,os,re,subprocess,sys
from pathlib import Path
from datetime import datetime,timezone
ROOT=Path(__file__).resolve().parents[3];os.chdir(ROOT)
INC='GF-CORE-08E1';RUNS=Path('spec/acceptance/runs');MANIFEST=Path(f'spec/{INC}-manifest.json');BASE=RUNS/'GF-CORE-08D5-local-summary.json'
def sha(b):return hashlib.sha256(b).hexdigest()
def file_sha(p):return sha(Path(p).read_bytes())
def git(*args):return subprocess.check_output(['git',*args])
def paths(b):return {p for p in b.decode().split('\0') if p}
def require(ok,msg):
    if not ok:raise RuntimeError(msg)
def verify(expected):
    require(file_sha(MANIFEST)==expected,'manifiesto distinto');m=json.loads(MANIFEST.read_text());require(m['increment']==INC,'incremento distinto')
    require(git('rev-parse','HEAD').decode().strip()==m['base_commit'],'HEAD distinto de D5');require(not git('diff','--cached','--name-only'),'index no vacío')
    for group in ('base_files_sha256','base_manifests_sha256','local_evidence_sha256_from_report','new_files_sha256'):
        for p,h in m[group].items():require(file_sha(p)==h,f'huella distinta: {p}')
        print(f'PASS {group}: {len(m[group])}',flush=True)
    prev=json.loads(BASE.read_text());require(file_sha(BASE)==m['base_summary_sha256'] and prev['full_08d_completed'] is True,'D5 no cerrado');require(prev['cumulative_distinct_tests_accredited']==501 and prev['cumulative_sql_control_groups_accredited']==25,'acumulado distinto')
    old_path=Path('spec/GF-CORE-08D5-manifest.json');old=json.loads(old_path.read_text());d5={**old['new_files_sha256'],str(old_path):file_sha(old_path),str(BASE):file_sha(BASE),**{v['path']:v['sha256'] for v in prev['logs'].values()}}
    require(len(d5)==9 and paths(git('diff-tree','--no-commit-id','--name-only','-r','-z','HEAD'))==set(d5),'commit D5 distinto')
    for p,h in d5.items():require(file_sha(p)==h and sha(git('show',f'HEAD:{p}'))==h,'bytes D5 distintos: '+p)
    for k in 'abcde':require(prev[f'gate_{k}_repository_validated'] is True,'puerta no cerrada: '+k)
    require(not prev['gate_e_completed'] and not prev['application_writes_exposed'] and not prev['financial_execution'] and not prev['production_ready'],'alcance distinto')
    seen=set()
    for p in m['verify_logs_from_summaries']:
        for log in json.loads(Path(p).read_text())['logs'].values():require(file_sha(log['path'])==log['sha256'],'evidencia distinta: '+log['path']);seen.add(log['path'])
    print('PASS evidencias históricas verificadas:',len(seen),'archivos distintos',flush=True)
    require(file_sha('off-chain/persistence-postgres/pnpm-lock.yaml')==m['base_lockfile_sha256'] and file_sha('off-chain/frontend-vue/pnpm-lock.yaml')==m['base_vue_lockfile_sha256'],'lockfiles distintos')
    new=set(m['new_files_sha256'])|{str(MANIFEST)};untracked=paths(git('ls-files','--others','--exclude-standard','-z'));require(new<=untracked,'archivos E1 ausentes')
    changes=paths(git('diff','--name-only','-z'))|untracked
    logs={p for p in changes if re.fullmatch(rf'spec/acceptance/runs/{INC}-baseline-\d{{8}}T\d{{6}}Z(?:-samples\.jsonl|\.txt)',p)}
    external=changes-new-logs;require(all(p in ('README.md','.github/workflows/ci.yml') or p.startswith(('infra/scripts/','experiments/')) for p in external),'cambios no clasificados: '+str(sorted(external)))
    print('PASS inventario externo delimitado:',len(external),flush=True);print('PASS integridad '+INC,flush=True);return external

def run(expected):
    external=verify(expected);ext={p:file_sha(p) for p in external}
    stamp=datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ');log=RUNS/f'{INC}-baseline-{stamp}.txt';raw=RUNS/f'{INC}-baseline-{stamp}-samples.jsonl';print('CAMPAÑA: baseline',flush=True)
    with raw.open('x'):pass
    with log.open('xb') as f:
        proc=subprocess.Popen([sys.executable,'-u','infra/postgres/tests/010_performance_lab.py',str(raw)],stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
        for line in iter(proc.stdout.readline,b''):f.write(line);f.flush();sys.stdout.buffer.write(line);sys.stdout.buffer.flush()
        rc=proc.wait()
        if any(file_sha(p)!=h for p,h in ext.items()):rc=1;f.write(b'FAIL trabajos externos cambiaron durante la campana\n');print('FAIL trabajos externos cambiaron durante la campaña',flush=True)
        marker=f'EXIT_CODE={rc}\n'.encode();f.write(marker);sys.stdout.buffer.write(marker);sys.stdout.buffer.flush()
    print('LOG='+str(log));print('SAMPLES='+str(raw));print('SAMPLES_SHA256='+file_sha(raw));return rc
if __name__=='__main__':
    try:
        require(len(sys.argv)==3 and sys.argv[1] in ('verify','run'),'uso: verify|run <sha-manifest>')
        if sys.argv[1]=='verify':verify(sys.argv[2]);print('EXIT_CODE=0');rc=0
        else:rc=run(sys.argv[2])
    except Exception as e:print('FAIL: '+str(e),file=sys.stderr);print('EXIT_CODE=1');rc=1
    sys.exit(rc)
