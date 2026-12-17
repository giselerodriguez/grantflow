#!/usr/bin/env python3
"""Integridad del delta de optimización SQL Partitionable de CORE-12B.3."""
import hashlib
import json
from pathlib import Path
import re
import subprocess

ROOT = Path(__file__).resolve().parents[2]
MANIFEST = 'spec/GF-CORE-12B3-partition-sql-manifest.json'
LEGACY_CRLF_SHA256 = {
 'spec/experiments/cardano/GF-CARDANO-012A-metrics.csv': '889440f9ed2ab52fe08a540db11fd2be6e143e6b10d8593ec7c0c16ad59c32dd',
 'spec/experiments/cardano/GF-CARDANO-012C-metrics.csv': '0d37f7dc2af75425b1546a341324d485864420bf43dd80c48fb45aed6a97319e',
 'spec/experiments/cardano/GF-CARDANO-012D-metrics.csv': 'b66d8123bd0ca8877f682a195868876296faad188f432dc256ec4c690a96dda5',
}


def require(ok,msg):
    if not ok: raise SystemExit('FAIL '+msg)


def sha(data): return hashlib.sha256(data).hexdigest()
def git(*args): return subprocess.check_output(['git',*args],cwd=ROOT)
def paths(raw): return set(raw.decode().split('\0'))-{''}


def main():
    m=json.loads((ROOT/MANIFEST).read_text())
    frozen,new,replaced,previous=(m[k] for k in ('frozen_files_sha256','new_files_sha256','replaced_files_sha256','replaced_files_before_sha256'))
    require(len(frozen)==2365 and len(new)==8 and len(replaced)==3 and not m['deleted_files'],'cardinalidad manifiesto')
    require(set(replaced)==set(previous) and not set(frozen)&(set(new)|set(replaced)) and not set(new)&set(replaced),'rutas repetidas')
    require(git('rev-parse','HEAD').decode().strip()==m['base_commit'],'HEAD diferente de base')
    require(paths(git('ls-tree','-r','--name-only','-z','HEAD'))==set(frozen)|set(previous),'inventario Git distinto de base')
    require(subprocess.run(['git','diff','--cached','--quiet'],cwd=ROOT).returncode==0,'staging no vacío')
    exact=legacy=0
    for path,expected in frozen.items():
        f=ROOT/path
        require(f.is_file() and not f.is_symlink(),'archivo ausente o inválido '+path)
        raw=f.read_bytes()
        if sha(raw)==expected: exact+=1;continue
        require(path in LEGACY_CRLF_SHA256 and sha(raw)==LEGACY_CRLF_SHA256[path],'hash '+path)
        committed=git('show','HEAD:'+path)
        require(sha(committed)==expected and b'\r\n' in raw and raw.replace(b'\r\n',b'\n')==committed,'CRLF no equivalente '+path)
        attrs=[path,'text','auto',path,'eol','lf',path,'filter','unspecified','']
        for flags in ((),('--cached',)):
            require(git('check-attr',*flags,'-z','text','eol','filter','--',path).decode().split('\0')==attrs,'atributos Git '+path)
        legacy+=1;print('PASS CRLF histórico preservado; HEAD exacto: '+path)
    for path,expected in previous.items(): require(sha(git('show','HEAD:'+path))==expected,'versión anterior '+path)
    for path,expected in {**new,**replaced}.items():
        f=ROOT/path;require(f.is_file() and not f.is_symlink() and sha(f.read_bytes())==expected,'hash '+path)
    changed=paths(git('diff','--name-only','-z','HEAD'))|paths(git('ls-files','--others','--exclude-standard','-z'))
    expected=set(new)|set(replaced)|{MANIFEST}
    require(expected<=changed and not set(frozen)&changed,'alcance de cambios')
    preserved=m['preserved_run_sha256']
    require(len(preserved)==4 and set(preserved)<=changed-expected,'evidencias anteriores ausentes')
    for path,expected_sha in preserved.items():
        raw=(ROOT/path).read_bytes()
        require(sha(raw)==expected_sha,'evidencia anterior modificada '+path)
        rc='EXIT_CODE=1' if '-sql-unit-' in path else 'EXIT_CODE=0'
        require(raw.decode().strip().endswith(rc),'cierre evidencia '+path)
    for path in changed-expected:
        require(re.fullmatch(r'spec/acceptance/runs/GF-CORE-12B3-partition-sql-(?:runner|unit|baseline|optimized)-[0-9]{8}T[0-9]{6}Z\.txt',path) is not None,'ruta ajena '+path)
        require((ROOT/path).is_file() and not (ROOT/path).is_symlink(),'log inválido '+path)
    print(f'PASS 12B.3 optimización SQL Partitionable: {len(frozen)} preservados; {len(new)} nuevos con hash + manifiesto; {len(replaced)} reemplazos')
    print(f'BASE PRESERVADA: EXACT={exact}; CRLF_HISTORICO_VERIFICADO={legacy}')
    print('PASS inventario, base y alcance Git; ninguna ruta fuera del delta modificada')
    print('PASS 4 evidencias WSL anteriores preservadas, incluido fallo de sonda')
    print('ESTADO CORE-12B.3 PARTITION_SQL_CANDIDATE; comparación medida; equivalencia SQL pendiente; no aceptación productiva')


if __name__=='__main__': main()
