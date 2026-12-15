#!/usr/bin/env python3
"""10C candidato: base exacta y campañas separadas. No certifica sin evidencia real."""
import hashlib,json,os,re,subprocess,sys
from pathlib import Path
from datetime import datetime,timezone
ROOT=Path(__file__).resolve().parents[2];os.chdir(ROOT)
INC='GF-CORE-10C';MANIFEST=Path(f'spec/{INC}-manifest.json');RUNS=Path('spec/acceptance/runs')
BASES=['GF-CORE-09A','GF-CORE-09B','GF-CORE-09C','GF-CORE-10A','GF-CORE-10B']
COMMANDS={'node':['node','--test','--test-reporter=spec',*[f'off-chain/tests/gf-core10c-{x}.test.mjs' for x in ('planning','adaptation','institutional')]],**{k:[sys.executable,'-B','-u','infra/financial-postgres/test-final.py',k] for k in ('integration','identity','performance')}}
def sha(b):return hashlib.sha256(b).hexdigest()
def digest(p):return sha(Path(p).read_bytes())
def git(*args):return subprocess.check_output(['git',*args])
def paths(b):return set(filter(None,b.decode().split('\0')))
def require(ok,msg):
    if not ok:raise RuntimeError(msg)
def verify(expected):
    require(digest(MANIFEST)==expected,'manifiesto 10C distinto');m=json.loads(MANIFEST.read_text());require(m['increment']==INC,'incremento distinto')
    require(git('rev-parse','HEAD').decode().strip()==m['base_commit'],'HEAD no es cierre 10B')
    mp=[Path(f'spec/{b}-manifest.json') for b in BASES];sp=[RUNS/f'{b}-local-summary.json' for b in BASES]
    for p,h in zip(mp,m['base_manifest_sha256'],strict=True):require(digest(p)==h,'manifiesto base distinto: '+str(p))
    a,b,c,d,e=[json.loads(p.read_text()) for p in mp];summaries=[json.loads(p.read_text()) for p in sp];sa,sb,sc,sd,se=summaries
    sh=[sb['base_summary_sha256'],c['base_summary_sha256'],d['base_summary_sha256'],e['base_summary_sha256'],m['base_summary_sha256']]
    for p,h in zip(sp,sh,strict=True):require(digest(p)==h and sha(git('show','HEAD:'+str(p)))==h,'resumen base distinto: '+str(p))
    for k,v in {'increment':'GF-CORE-10B','status':'POSTGRES_DUAL_TRANSITIONS_LAB_CUT_VALIDATED','manifest_sha256':m['base_manifest_sha256'][-1],'cumulative_distinct_tests_accredited':600,'cumulative_sql_control_groups_accredited':39,'next_increment':INC,'sp_postgresql_financial_validated':False,'rf_arq_001_validated':False}.items():require(se.get(k)==v,'resumen 10B: '+k)
    for k,ev in m['base_b_logs'].items():require(se['logs'][k]==ev,'log 10B distinto: '+k)
    base=dict(a['base_files_sha256'])
    for x in (a,b,c,d,e):base.update(x['new_files_sha256']);base.update(x.get('replaced_files_after_sha256',{}))
    for p,h in zip(mp,m['base_manifest_sha256'],strict=True):base[str(p)]=h
    for p,h in zip(sp,sh,strict=True):base[str(p)]=h
    for summary in summaries:
        for ev in summary['logs'].values():base[ev['path']]=ev['sha256']
    ignored=set(a['base_ignored_files_sha256']);tracked=set(base)-ignored
    require(len(base)==1969 and len(tracked)==1960 and paths(git('ls-files','-z'))==tracked,'inventario base 10B distinto')
    ignored_now=subprocess.run(['git','check-ignore','-z','--stdin'],input=b'\0'.join(p.encode() for p in sorted(ignored))+b'\0',stdout=subprocess.PIPE,check=True).stdout
    require(paths(ignored_now)==ignored,'auxiliares distintos')
    replaced=m['replaced_files_after_sha256'];require(not git('diff','--cached','--name-only') and paths(git('diff','--name-only','-z'))==set(replaced),'cambios Git inesperados')
    for p,h in base.items():
        if p in replaced:require(sha(git('show','HEAD:'+p))==h and m['replaced_files_before_sha256'][p]==h and digest(p)==replaced[p],'reemplazo distinto: '+p)
        else:require(digest(p)==h,'archivo base distinto: '+p)
    for p,h in m['new_files_sha256'].items():require(digest(p)==h,'archivo 10C distinto: '+p)
    new=set(m['new_files_sha256'])|{str(MANIFEST)};untracked=paths(git('ls-files','--others','--exclude-standard','-z'))
    logs={p for p in untracked if re.fullmatch(rf'spec/acceptance/runs/{INC}-(node|integration|identity|performance)-\d{{8}}T\d{{6}}Z\.txt',p)}
    require(untracked==new|logs,'archivos inesperados/faltantes: '+str(sorted(untracked^(new|logs))))
    print('PASS base 10B: 1960 archivos Git, 9 auxiliares y 1969 huellas',flush=True);print('PASS integridad '+INC,flush=True)
    return m,new|set(replaced),logs

def run(expected,kind):
    require(kind in COMMANDS,'batería desconocida');verify(expected)
    stamp=datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ');log=RUNS/f'{INC}-{kind}-{stamp}.txt'
    with log.open('xb') as f:
        p=subprocess.Popen(COMMANDS[kind],stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
        for line in iter(p.stdout.readline,b''):f.write(line);sys.stdout.buffer.write(line);sys.stdout.buffer.flush()
        rc=p.wait();line=f'EXIT_CODE={rc}\n'.encode();f.write(line);sys.stdout.buffer.write(line);sys.stdout.buffer.flush()
    print('LOG='+str(log));print('LOG_SHA256='+digest(log));return rc
if __name__=='__main__':
    try:
        if len(sys.argv)==3 and sys.argv[1]=='verify':verify(sys.argv[2]);rc=0
        elif len(sys.argv)==4 and sys.argv[1]=='run':sys.exit(run(*sys.argv[2:]))
        else:raise RuntimeError('uso: verify <sha> | run <sha> node|integration|identity|performance; aceptación reservada a evaluación de evidencias reales')
        print('EXIT_CODE=0');sys.exit(rc)
    except Exception as e:print('FAIL: '+str(e),file=sys.stderr);print('EXIT_CODE=1');sys.exit(1)
