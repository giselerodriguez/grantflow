#!/usr/bin/env python3
"""Verifica integridad del candidato y preservación de la base; no ejecuta pruebas."""
import argparse, hashlib, json, re, subprocess
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
MANIFEST='spec/GF-CORE-12A-joint-obligations-manifest.json'
def require(ok,msg):
    if not ok: raise SystemExit('FAIL '+msg)
def git(*args): return subprocess.check_output(['git',*args],cwd=ROOT)
def sha(b): return hashlib.sha256(b).hexdigest()
def main():
    p=argparse.ArgumentParser();p.add_argument('--files-only',action='store_true');args=p.parse_args()
    m=json.loads((ROOT/MANIFEST).read_text())
    for group in ('new_files_sha256','frozen_files_sha256','replaced_files_sha256'):
        for name,want in m[group].items():
            f=ROOT/name
            require(f.is_file() and not f.is_symlink() and sha(f.read_bytes())==want,'hash '+name)
    print(f"PASS 12A obligaciones conjuntas: {len(m['new_files_sha256'])} nuevos con hash + manifiesto; {len(m['replaced_files_sha256'])} reemplazos; preservados {len(m['frozen_files_sha256'])}")
    if not args.files_only:
        require(git('rev-parse','HEAD').decode().strip()==m['base_commit'],'HEAD diferente de base')
        require(subprocess.run(['git','diff','--cached','--quiet'],cwd=ROOT).returncode==0,'staging no vacío')
        for name,want in m['replaced_files_before_sha256'].items():
            require(sha(git('show','HEAD:'+name))==want,'base '+name)
        allowed=set(m['new_files_sha256'])|set(m['replaced_files_sha256'])|{MANIFEST}
        changed=set(git('diff','--name-only','-z','HEAD').decode().split('\0')+git('ls-files','--others','--exclude-standard','-z').decode().split('\0'))-{''}
        require(allowed<=changed,'faltan rutas del delta')
        for name in changed-allowed:
            require(re.fullmatch(r'spec/acceptance/runs/GF-CORE-12A-joint-obligations-(?:node|sql)-[0-9]{8}T[0-9]{6}Z\.txt',name) is not None,'ruta ajena '+name)
        print('PASS base y alcance Git; bytes anteriores en commit base')
    else: print('OBS sólo archivos, sin comprobación Git')
    print('ESTADO CORE-12A IN_PROGRESS; SQL pendiente; no aceptación de producción')
if __name__=='__main__':main()
