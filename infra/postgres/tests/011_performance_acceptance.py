#!/usr/bin/env python3
"""E2: verificar fuentes, ejecutar una batería por llamada, conservar evidencias."""
import hashlib,json,os,re,subprocess,sys
from pathlib import Path
from datetime import datetime,timezone
ROOT=Path(__file__).resolve().parents[3];os.chdir(ROOT)
INC='GF-CORE-08E2';RUNS=Path('spec/acceptance/runs');MANIFEST=Path(f'spec/{INC}-manifest.json');BASE=RUNS/'GF-CORE-08E1-local-summary.json'
TESTS={'snapshot-release':5,'reader-postgres':4,'authorized-reader-postgres':6,'writer-postgres':9,'catalogue-write-postgres':8,'authorized-writer-postgres':6,'limits-postgres':4}
def sha(b):return hashlib.sha256(b).hexdigest()
def file_sha(p):return sha(Path(p).read_bytes())
def git(*args):return subprocess.check_output(['git',*args])
def paths(b):return {p for p in b.decode().split('\0') if p}
def require(ok,msg):
    if not ok:raise RuntimeError(msg)
def verify(expected):
    require(file_sha(MANIFEST)==expected,'manifiesto distinto');m=json.loads(MANIFEST.read_text());require(m['increment']==INC,'incremento distinto')
    require(git('rev-parse','HEAD').decode().strip()==m['base_commit'],'HEAD distinto de E1');require(not git('diff','--cached','--name-only'),'index no vacío')
    for group in ('base_files_sha256','base_manifests_sha256','local_evidence_sha256_from_report','new_files_sha256','replaced_files_after_sha256'):
        for p,h in m[group].items():require(file_sha(p)==h,f'huella distinta: {p}')
        print(f'PASS {group}: {len(m[group])}',flush=True)
    for p,h in m['replaced_files_before_sha256'].items():require(sha(git('show',f'HEAD:{p}'))==h,'fuente anterior distinta: '+p)
    prev=json.loads(BASE.read_text());require(file_sha(BASE)==m['base_summary_sha256'] and prev['status']=='PERFORMANCE_BASELINE_VALIDATED','E1 no cerrado');require(prev['cumulative_distinct_tests_accredited']==501 and prev['cumulative_sql_control_groups_accredited']==25,'acumulado distinto')
    old_path=Path('spec/GF-CORE-08E1-manifest.json');old=json.loads(old_path.read_text());e1={**old['new_files_sha256'],str(old_path):file_sha(old_path),str(BASE):file_sha(BASE),**{v['path']:v['sha256'] for v in prev['logs'].values()}}
    require(len(e1)==11 and paths(git('diff-tree','--no-commit-id','--name-only','-r','-z','HEAD'))==set(e1),'commit E1 distinto')
    for p,h in e1.items():require(file_sha(p)==h and sha(git('show',f'HEAD:{p}'))==h,'bytes E1 distintos: '+p)
    require(prev['performance_baseline']['samples']==2912 and prev['performance_baseline']['percentiles_recomputed'] is True,'baseline distinta')
    for k in 'abcde':require(prev[f'gate_{k}_repository_validated'] is True,'puerta histórica no cerrada: '+k)
    seen=set()
    for p in m['verify_logs_from_summaries']:
        for log in json.loads(Path(p).read_text())['logs'].values():require(file_sha(log['path'])==log['sha256'],'evidencia distinta: '+log['path']);seen.add(log['path'])
    print('PASS evidencias históricas verificadas:',len(seen),'archivos distintos',flush=True)
    require(file_sha('off-chain/persistence-postgres/pnpm-lock.yaml')==m['base_lockfile_sha256'] and file_sha('off-chain/frontend-vue/pnpm-lock.yaml')==m['base_vue_lockfile_sha256'],'lockfiles distintos')
    new=set(m['new_files_sha256'])|{str(MANIFEST)};modified=set(m['replaced_files_after_sha256']);untracked=paths(git('ls-files','--others','--exclude-standard','-z'));tracked=paths(git('diff','--name-only','-z'))
    logs={p for p in untracked if re.fullmatch(rf'spec/acceptance/runs/{INC}-(?:'+ '|'.join(map(re.escape,TESTS))+r'|focus)-\d{8}T\d{6}Z(?:-samples\.jsonl|\.txt)',p)}
    require(tracked==modified and untracked==new|logs,'inventario inesperado: '+str(sorted((tracked^modified)|(untracked^(new|logs)))))
    print('PASS inventario limpio: 0 trabajos externos',flush=True);print('PASS integridad '+INC,flush=True)
    return set(new)|modified

def run(expected,name):
    verify(expected);stamp=datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ');log=RUNS/f'{INC}-{name}-{stamp}.txt';raw=RUNS/f'{INC}-{name}-{stamp}-samples.jsonl';print('CAMPAÑA: '+name,flush=True)
    if name=='focus':
        with raw.open('x'):pass
        args=[sys.executable,'-u','infra/postgres/tests/011_performance_focus_lab.py',str(raw)];cwd=ROOT
    else:
        require(name in TESTS,'campaña desconocida');args=['node','--test','--test-reporter=spec',f'tests/{name}.test.mjs'];cwd=ROOT/'off-chain/persistence-postgres'
    with log.open('xb') as f:
        proc=subprocess.Popen(args,cwd=cwd,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
        for line in iter(proc.stdout.readline,b''):f.write(line);f.flush();sys.stdout.buffer.write(line);sys.stdout.buffer.flush()
        rc=proc.wait();marker=f'EXIT_CODE={rc}\n'.encode();f.write(marker);sys.stdout.buffer.write(marker);sys.stdout.buffer.flush()
    print('LOG='+str(log));print('LOG_SHA256='+file_sha(log))
    if name=='focus':print('SAMPLES='+str(raw));print('SAMPLES_SHA256='+file_sha(raw))
    return rc
if __name__=='__main__':
    try:
        require((len(sys.argv)==3 and sys.argv[1]=='verify') or (len(sys.argv)==4 and sys.argv[1]=='run'),'uso: verify <sha> | run <sha> <campaña>')
        if sys.argv[1]=='verify':verify(sys.argv[2]);print('EXIT_CODE=0');rc=0
        else:rc=run(sys.argv[2],sys.argv[3])
    except Exception as e:print('FAIL: '+str(e),file=sys.stderr);print('EXIT_CODE=1');rc=1
    sys.exit(rc)
