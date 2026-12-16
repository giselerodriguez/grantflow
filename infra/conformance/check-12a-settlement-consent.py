#!/usr/bin/env python3
"""Integridad y alcance del delta de consentimiento; no ejecuta tests."""
import argparse, hashlib, json, re, subprocess
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
MANIFEST='spec/GF-CORE-12A-settlement-consent-manifest.json'
def require(ok,msg):
    if not ok:raise SystemExit('FAIL '+msg)
def git(*a):return subprocess.check_output(['git',*a],cwd=ROOT)
def main():
    p=argparse.ArgumentParser();p.add_argument('--files-only',action='store_true');args=p.parse_args()
    m=json.loads((ROOT/MANIFEST).read_text())
    for group in ('new_files_sha256','frozen_files_sha256'):
        for name,want in m[group].items():
            f=ROOT/name;require(f.is_file() and not f.is_symlink() and hashlib.sha256(f.read_bytes()).hexdigest()==want,'hash '+name)
    print(f"PASS 12A consentimiento: {len(m['new_files_sha256'])} archivos con hash + manifiesto; preservados {len(m['frozen_files_sha256'])}")
    if not args.files_only:
        require(git('rev-parse','HEAD').decode().strip()==m['base_commit'],'HEAD diferente de base')
        require(subprocess.run(['git','diff','--cached','--quiet'],cwd=ROOT).returncode==0,'staging no vacío')
        allowed=set(m['new_files_sha256'])|{MANIFEST}
        changed=set(git('diff','--name-only','-z','HEAD').decode().split('\0')+git('ls-files','--others','--exclude-standard','-z').decode().split('\0'))-{''}
        require(allowed<=changed,'faltan rutas nuevas')
        for name in changed-allowed:require(re.fullmatch(r'spec/acceptance/runs/GF-CORE-12A-settlement-consent-(?:node|sql)-[0-9]{8}T[0-9]{6}Z\.txt',name) is not None,'ruta ajena '+name)
        print('PASS base y alcance Git')
    else:print('OBS sólo archivos, sin comprobación Git')
    print('ESTADO CORE-12A IN_PROGRESS; SQL pendiente; no aceptación de producción')
if __name__=='__main__':main()
