#!/usr/bin/env python3
"""Archivo y verificación del cierre negativo. No compila, evalúa, firma ni envía."""
import hashlib
import io
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import zipfile

ROOT = Path(__file__).resolve().parents[2]
BASE = '610e57195ea5082f5d2f9ac7c94e010712c8e5e7'
OLD = 'spec/GF-CORE-11B-delta-manifest.json'
OLD_SHA = '785eeeef68a1bddaf01f5e749ec481e1899005af6c7e734cf2a8a9007f606c97'
A = 'spec/acceptance/artifacts/GF-CORE-11B/'
PH = A + 'physical/'
PACKAGE = A + 'negative-close-package.json'
CLOSE = 'spec/GF-CORE-11B-cierre-negativo.json'
ARCHIVE11A = 'spec/acceptance/artifacts/GF-CORE-11A/plutus.json'
BLUE11A = 'dcf41f1931e060314dbda8dcc1b3f1de357fac73b4d9b6ff5074519fe502f084'
SOURCE = 'cd29c497bc4c8925f6ab86dc4429b80d30f73add6fa5b5ab41984c380148cfbd'
BLUE = '0a0a19230f166dd5476a13b125c718b0a098b7286abf44f39e4dd7ed786f1293'
RUN = 'spec/acceptance/runs/GF-CORE-11B-physical-wsl-20261216T'
LOGS = {RUN+k+'Z.txt':v for k,v in {
 '000509':'c1355d889f8ddd5752456426271ff930ef5d35bb9d21d54ff1f1e8956fd144aa',
 '000702':'4b90f3bd33dab0d0939c0ef008257811f1b1904a00134d13ec86881587bc162d',
 '000922':'76830de2e2d82fe8d4370bdcbb9ad6961d4abe0236d8f308c70b40c7c6334731',
 '001139':'f65ab6beaabbc187680d403b26bb2645fb24dcef9a799c23e65444bcc9f7498b'}.items()}
FILES = ['plutus.json','source.sha256','blueprint.sha256','applied-scripts.json',
 'publication-parameters.json','publication-results.json','publication-capital_custody.cbor.hex',
 'publication-financial_custody.cbor.hex','build-sources.zip','build-source-inventory.json']
STATUS = 'CLOSED_EXPERIMENTAL_NEGATIVE_PHYSICAL_PUBLICATION_BLOCKED'


def need(ok, message):
    if not ok:
        raise RuntimeError(message)


def sha(b):
    return hashlib.sha256(b).hexdigest()


def safe_read(p):
    need(p.is_file() and not p.is_symlink(), f'Archivo ausente o no regular: {p}')
    return p.read_bytes()


def read(p):
    q = ROOT/p
    need(q.resolve().is_relative_to(ROOT), f'Ruta fuera de repo: {p}')
    return safe_read(q)


def git(*args):
    return subprocess.check_output(['git',*args],cwd=ROOT)


def paths(raw):
    return {os.fsdecode(p) for p in raw.split(b'\0') if p}


def verify(mapping):
    for p,h in mapping.items():
        need(sha(read(p))==h, f'SHA-256 distinto: {p}')


def canonical_json(x):
    return (json.dumps(x,ensure_ascii=False,indent=2,sort_keys=True)+'\n').encode()


def put_once(p,b):
    q = ROOT/p
    need(q.resolve().is_relative_to(ROOT),f'Ruta fuera de repo: {p}')
    if q.exists():
        need(read(p)==b,f'No se sobreescribe evidencia distinta: {p}')
    else:
        q.parent.mkdir(parents=True,exist_ok=True)
        with q.open('xb') as f: f.write(b)


def history():
    need(sha(read(OLD))==OLD_SHA and read(A+'manifest-before-negative-close.json')==read(OLD),'Manifiesto de entrada distinto')
    m=json.loads(read(OLD)); pkg=json.loads(read(PACKAGE))
    need(m['base_commit']==BASE and len(m['new_files_sha256'])==90 and len(m['frozen_dependencies_sha256'])==52,'Entrada inesperada')
    verify(m['new_files_sha256']); verify(m['frozen_dependencies_sha256']); verify(pkg['files_sha256']); verify(LOGS)
    summary='spec/acceptance/runs/GF-CORE-11A-local-summary.json'
    need(sha(read(summary))==m['base_summary_sha256'],'Resumen 11A distinto')
    s=json.loads(read(summary));verify(s['sources_sha256']);verify(s['logs_sha256'])
    need(s['cumulative_distinct_tests_accredited']==649 and s['cumulative_sql_control_groups_accredited']==50,'Contabilidad 11A distinta')
    need(sha(read(ARCHIVE11A))==BLUE11A and sha(read('on-chain/plutus.json'))==BLUE11A,'Blueprint 11A alterado')
    for name in ('performance','structural'):
        path=A+'sources-before-'+name+'.zip'; prior=A+'manifest-before-'+name+'.json'
        old=json.loads(read(prior)); expected=old['new_files_sha256']
        with zipfile.ZipFile(io.BytesIO(read(path))) as z:
            need(len(z.namelist())==len(set(z.namelist()))==17 and z.testzip() is None,'ZIP histórico inválido')
            for p in z.namelist():
                h=sha(read(prior)) if p==OLD else expected.get(p)
                need(sha(z.read(p))==h,f'Miembro histórico distinto: {name}/{p}')
        print(f'PASS archivo histórico {name}: 17/17 miembros; {sha(read(path))}')
    all_files={**m['new_files_sha256'],**pkg['files_sha256'],**LOGS,OLD:OLD_SHA,PACKAGE:sha(read(PACKAGE))}
    print('PASS entrada: 90 archivos, 52 dependencias, 22 fuentes y 12 logs 11A; blueprint intacto')
    return m,pkg,all_files


def preflight(complete=False,staged=False):
    m,pkg,all_files=history()
    need(git('rev-parse','HEAD').decode().strip()==BASE,'HEAD no es el cierre 11A')
    need(git('branch','--show-current').decode().strip()=='main','Rama distinta de main')
    need(sha(git('show',BASE+':README.md'))==pkg['readme_base_sha256'],'README base distinto')
    allowed=set(all_files)|{PH+p for p in FILES}|{CLOSE}
    modified=paths(git('diff','HEAD','--name-only','-z'))
    need(modified <= allowed and 'README.md' in modified,'Cambios versionados ajenos o README no actualizado')
    untracked=paths(git('ls-files','--others','--exclude-standard','-z'))
    need(untracked<=allowed,'Archivos ajenos al cierre: '+str(sorted(untracked-allowed)))
    if not staged:
        need(not git('diff','--cached','--name-only','-z'),'Índice no vacío; no mezclar cambios')
        need(modified=={'README.md'},'Cambios versionados inesperados')
    if complete:
        need(all((ROOT/p).is_file() for p in allowed),'Faltan archivos del cierre')
    return m,pkg,all_files


def get_json_lines(log,prefix):
    return [json.loads(l[len(prefix):]) for l in log.splitlines() if l.startswith(prefix)]


def one(log,prefix):
    a=get_json_lines(log,prefix);need(len(a)==1,'Registro ausente/duplicado '+prefix);return a[0]


def raw_script(code):
    b=bytes.fromhex(code);need(len(b)>0 and b[0]>>5==2,'Script no es CBOR bytes')
    tag=b[0]&31
    if tag<24: n,off=tag,1
    else:
        need(24<=tag<=27,'Longitud CBOR de script inválida')
        off=1+(1<<(tag-24));n=int.from_bytes(b[1:off],'big')
    need(len(b)==off+n,'Tamaño CBOR de script no concuerda')
    return b[off:],off


def fingerprint_map(src):
    # Equivale al sha256sum de la lista ordenada que usó run-11b-physical.sh.
    need(all('\n' not in p and '\\' not in p for p in src),'Nombre con escape GNU: revisar fuente manualmente')
    return sha(b''.join((sha(src[p])+'  '+p+'\n').encode('utf-8') for p in sorted(src,key=lambda x:x.encode('utf-8'))))


def collect_sources(root):
    pths=[root/'aiken.toml',root/'aiken.lock']
    for d in ('lib','validators'):
        need((root/d).is_dir(),f'Falta {d}')
        for p in (root/d).rglob('*'):
            need(not p.is_symlink(),f'Enlace inesperado: {p}')
            if p.is_file(): pths.append(p)
    return {p.relative_to(root).as_posix():safe_read(p) for p in pths}


def validate_physical(data):
    log=read(RUN+'001139Z.txt').decode();build=read(RUN+'000509Z.txt').decode()
    ident=one(log,'11B IDENTIDADES DIMENSIONALES ');need(ident==one(build,'11B IDENTIDADES DIMENSIONALES '),'Identidades build/publicación distintas')
    need(sha(data['plutus.json'])==BLUE and data['blueprint.sha256'].decode().strip()==BLUE and data['source.sha256'].decode().strip()==SOURCE,'Huella de compilación distinta')
    need('SOURCE_SHA256='+SOURCE in build and 'BLUEPRINT_SHA256='+BLUE in build,'Log build distinto')
    app=json.loads(data['applied-scripts.json']);need(app['blueprint_sha256']==BLUE and app['definition_bound'] is False and app['seed']==ident['seed'] and app['manifest_placeholder']==ident['manifest_placeholder'] and app['metrics']==ident['scripts'],'Aplicados no corresponden al log')
    need(set(app['scripts'])==set(ident['scripts']),'Roles aplicados distintos')
    for role,entry in app['scripts'].items():
        m=ident['scripts'][role]; need(entry['script']['version']=='V3','Versión de script distinta')
        raw,over=raw_script(entry['script']['code']);h=hashlib.blake2b(b'\x03'+raw,digest_size=28).hexdigest()
        need(h==entry['hash']==m['hash'] and len(raw)==m['ledger_script_bytes'] and over==m['transport_overhead_bytes'] and len(raw)+over==m['transport_bytes'],f'Hash/tamaño aplicado distinto: {role}')
    pars=json.loads(data['publication-parameters.json']); logged=one(log,'11B PARAMETROS '); models=one(log,'11B COST_MODELS ')
    need({**pars['params'],'protocol_major_ver':int(pars['raw']['protocol_major_ver'])}==logged and pars['models']==models,'Parámetros/modelos distintos del log')
    need(str(pars['raw']['epoch'])==logged['epoch'] and str(pars['raw']['max_tx_size'])==logged['max_tx_size'] and str(pars['raw']['max_tx_ex_mem'])==logged['max_tx_ex_mem'] and str(pars['raw']['max_tx_ex_steps'])==logged['max_tx_ex_steps'],'Respuesta raw no corresponde')
    result=json.loads(data['publication-results.json']); expected= get_json_lines(log,'BLOCK 11B PUBLICACION ')+get_json_lines(log,'PASS 11B PUBLICACION SINTETICA ')
    need(result['blueprint_sha256']==BLUE and str(result['epoch'])==logged['epoch'] and all(result[k] is False for k in ('signed','submitted','ledger_phase1')),'Resultado físico distinto')
    need(len(result['results'])==6 and {x['role']:x for x in result['results']}=={x['role']:x for x in expected},'Roles/resultados de publicación distintos')
    gate=one(log,'11B PUERTA PUBLICACION ');need(gate['pass']==2 and gate['total']==6 and gate['deployable'] is False and log.rstrip().endswith('EXIT_CODE=2'),'Resultado negativo no acreditado')
    for entry in get_json_lines(log,'11B CBOR PUBLICACION '):
        b=bytes.fromhex(data['publication-'+entry['role']+'.cbor.hex'].decode().strip())
        need(len(b)==entry['unsigned_bytes'] and sha(b)==entry['cbor_sha256'],'CBOR de publicación distinto: '+entry['role'])
    with zipfile.ZipFile(io.BytesIO(data['build-sources.zip'])) as z:
        need(len(z.namelist())==len(set(z.namelist())) and z.testzip() is None,'Archivo de fuentes corrupto')
        src={p:z.read(p) for p in z.namelist()}
        need(all(p in ('aiken.toml','aiken.lock') or ((p.startswith('lib/') or p.startswith('validators/')) and '..' not in Path(p).parts) for p in src),'Ruta de fuentes inválida')
        inv=json.loads(data['build-source-inventory.json'])
        need(inv=={'source_sha256':SOURCE,'files_sha256':{p:sha(v) for p,v in src.items()}} and fingerprint_map(src)==SOURCE,'Inventario de fuentes no reproduce compilación')
    print(f'PASS artefactos: 6 scripts aplicados, blueprint, parámetros, resultados, 2 CBOR y {len(src)} fuentes exactas')
    return gate,logged


def prepare(work):
    m,pkg,all_files=preflight()
    work=Path(work).expanduser().resolve();need(work.parent==Path.home().resolve() and work.name=='grantflow-11b-physical-bSglDj68','Usar WORKDIR original acreditado')
    sources=collect_sources(work/'on-chain');need(fingerprint_map(sources)==SOURCE,'Fuentes originales del WORKDIR distintas de la huella registrada')
    need(fingerprint_map(collect_sources(ROOT/'on-chain'))==SOURCE,'Fuentes del repo distintas del WORKDIR acreditado; no cerrar hasta reconciliar')
    data={p:safe_read(work/('on-chain/plutus.json' if p=='plutus.json' else p)) for p in FILES[:-2]}
    buf=io.BytesIO()
    with zipfile.ZipFile(buf,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=9) as z:
        for p,b in sorted(sources.items()):
            info=zipfile.ZipInfo(p,(2026,12,16,0,5,9));info.compress_type=zipfile.ZIP_DEFLATED;z.writestr(info,b)
    data['build-sources.zip']=buf.getvalue();data['build-source-inventory.json']=canonical_json({'source_sha256':SOURCE,'files_sha256':{p:sha(v) for p,v in sources.items()}})
    gate,params=validate_physical(data)
    for p,b in data.items():put_once(PH+p,b)
    all_files.update({PH+p:sha(b) for p,b in data.items()})
    doc={'status':STATUS,'increment':'GF-CORE-11B','base_commit':BASE,'functional_accepted':False,'deployable':False,'family_activated':False,'ledger_authenticated':False,'rf_arq_001_satisfied':False,'core_11c':'BLOCKED','active_cardano_research_authorized':False,'general_cardano_impossibility_proven':False,'signed':False,'submitted':False,'ledger_phase1':False,'formal_tests_11a':649,'candidate_tests':759,'sql_groups':50,'source_sha256':SOURCE,'blueprint_sha256':BLUE,'preprod_parameters':params,'publication_gate':gate,'previous_manifest_sha256':OLD_SHA,'configuration_failure_reconstructed_sha256_verified':LOGS[RUN+'000922Z.txt'],'files_sha256':all_files}
    put_once(CLOSE,canonical_json(doc));print('PASS cierre preparado; no aceptación, CORE-11C bloqueado, RF-ARQ-001 incumplido');print('MANIFEST_SHA256='+sha(read(CLOSE)))


def closure():
    m,pkg,all_files=history();data={p:read(PH+p) for p in FILES};gate,params=validate_physical(data)
    all_files.update({PH+p:sha(b) for p,b in data.items()})
    d=json.loads(read(CLOSE));need(d['status']==STATUS and d['base_commit']==BASE and d['files_sha256']==all_files and d['publication_gate']==gate and d['preprod_parameters']==params,'Manifiesto final distinto')
    need(all(d[k] is False for k in ('functional_accepted','deployable','family_activated','ledger_authenticated','rf_arq_001_satisfied','active_cardano_research_authorized','general_cardano_impossibility_proven','signed','submitted','ledger_phase1')) and d['core_11c']=='BLOCKED' and d['candidate_tests']==759 and d['formal_tests_11a']==649 and d['sql_groups']==50,'Estado de cierre inválido')
    all_files[CLOSE]=sha(read(CLOSE));return all_files


def stage():
    preflight(complete=True);files=closure()
    git('add','--',*sorted(files))
    need(paths(git('diff','--cached','--name-only','-z'))==set(files),'Stage no coincide con alcance exacto')
    for p,h in files.items():need(sha(git('show',':'+p))==h,'Git modificó bytes al preparar: '+p)
    need(not git('diff','--name-only','-z'),'Cambios posteriores al stage')
    print(f'PASS STAGE {len(files)} rutas; bytes exactos; sin cambios económicos')


def verify_commit():
    files=closure();need(git('rev-parse','HEAD^').decode().strip()==BASE,'Padre del cierre distinto')
    need(paths(git('diff','--name-only','-z',BASE,'HEAD'))==set(files),'Commit con rutas inesperadas')
    for p,h in files.items():need(sha(git('show','HEAD:'+p))==h,'Blob del commit distinto: '+p)
    need(not git('status','--porcelain','-z'),'Repositorio no limpio')
    print('PASS COMMIT '+git('rev-parse','HEAD').decode().strip()+f'; {len(files)} rutas verificadas')


# Filtro focalizado antes de push: no imprime credenciales, no certifica ausencia universal.
PATTERNS={
 'Blockfrost':rb'(?<![A-Za-z0-9])(?:preprod|preview|mainnet)[A-Za-z0-9]{32}(?![A-Za-z0-9])',
 'GitHub':rb'\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,})\b',
 'AWS':rb'\b(?:AKIA|ASIA)[A-Z0-9]{16}\b',
 'Cardano private':rb'\b(?:addr|stake|root|acct|pool|payment|drep)_x?sk1[023456789acdefghjklmnpqrstuvwxyz]{40,}\b',
 'xprv':rb'\bxprv[0-9A-Za-z]{60,}\b',
 'PEM private':rb'-----BEGIN (?:[A-Z0-9]+ )?PRIVATE KEY-----\r?\n[A-Za-z0-9+/]{40,}',
}

def scan_bytes(b,name,depth=0):
    need(depth<=4,'Archivo anidado excesivo: '+name)
    hits=[k for k,v in PATTERNS.items() if re.search(v,b,re.I if k=='Cardano private' else 0)]
    if b[:4]==b'PK\x03\x04':
        with zipfile.ZipFile(io.BytesIO(b)) as z:
            need(sum(i.file_size for i in z.infolist())<=100_000_000,'ZIP demasiado grande para auditoría: '+name)
            for i in z.infolist():
                if not i.is_dir(): hits.extend(scan_bytes(z.read(i),name+'!'+i.filename,depth+1))
    return hits


def audit_push():
    verify_commit();need(git('branch','--show-current').decode().strip()=='main','Rama distinta de main')
    remote=git('config','--get','remote.origin.url').decode().strip()
    need(remote in ('git@github.com:giselerodriguez/grantflow.git','https://github.com/giselerodriguez/grantflow.git','https://github.com/giselerodriguez/grantflow'),'Origin inesperado: revisar sin imprimir credenciales')
    need(subprocess.run(['git','merge-base','--is-ancestor','origin/main','HEAD'],cwd=ROOT).returncode==0,'Remoto divergente; no force push')
    commits=int(git('rev-list','--count','origin/main..HEAD'))
    names=git('log','--format=','--name-only','-z','origin/main..HEAD').split(b'\0')
    suspect=[os.fsdecode(n) for n in names if re.search(rb'(?:^|/)\.env(?:$|\.(?!example$))|(?:^|/)(?:id_rsa|id_ed25519|[^/]+\.skey)$',n.strip())]
    need(not suspect,'Rutas sensibles históricas detectadas; revisar sin publicar: '+str(sorted(set(suspect))))
    objects=git('rev-list','--objects','origin/main..HEAD').splitlines()
    found=[];n=0
    with subprocess.Popen(['git','cat-file','--batch'],cwd=ROOT,stdin=subprocess.PIPE,stdout=subprocess.PIPE) as proc:
        for line in objects:
            oid,_,name=line.partition(b' ');proc.stdin.write(oid+b'\n');proc.stdin.flush()
            header=proc.stdout.readline().split();need(len(header)==3,'Objeto Git no disponible')
            size=int(header[2]);need(size<=100_000_000,'Objeto demasiado grande: '+oid.decode())
            b=proc.stdout.read(size);need(len(b)==size and proc.stdout.read(1)==b'\n','Objeto Git truncado')
            if header[1]!=b'blob':continue
            n+=1;labels=scan_bytes(b,os.fsdecode(name))
            if labels:found.append((oid.decode(),os.fsdecode(name),sorted(set(labels))))
    need(not found,'Posibles secretos; NO PUSH (hash/ruta/clase, sin valores): '+str(found))
    print(f'PASS filtro focalizado de publicación: {commits} commits, {n} blobs; no coincidencias de patrones conocidos; no garantía universal')


def main():
    cmd=sys.argv[1:]
    if cmd==['preflight']:preflight();print('PASS preflight; artefactos originales aún no copiados')
    elif len(cmd)==2 and cmd[0]=='prepare':prepare(cmd[1])
    elif cmd==['stage']:stage()
    elif cmd==['verify-commit']:verify_commit()
    elif cmd==['audit-push']:audit_push()
    else:raise RuntimeError('Uso: preflight | prepare WORKDIR | stage | verify-commit | audit-push')

if __name__=='__main__':
    try:main()
    except (RuntimeError,KeyError,ValueError,OSError,subprocess.CalledProcessError,zipfile.BadZipFile) as e:
        print('FAIL CIERRE: '+str(e),file=sys.stderr);sys.exit(1)
