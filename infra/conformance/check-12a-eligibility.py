#!/usr/bin/env python3
"""Verifica la entrega 12A y preservación de fuentes/evidencias previas. No ejecuta pruebas."""
import argparse, hashlib, json, re, subprocess
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
MANIFEST='spec/GF-CORE-12A-eligibility-manifest.json'
def fail(msg):raise SystemExit('FAIL '+msg)
def require(ok,msg):
 if not ok:fail(msg)
def git(*args):return subprocess.check_output(['git',*args],cwd=ROOT)
def verify_group(rows):
 for name,want in rows.items():
  p=ROOT/name
  require(p.is_file() and not p.is_symlink() and hashlib.sha256(p.read_bytes()).hexdigest()==want,'hash '+name)
def main():
 parser=argparse.ArgumentParser();parser.add_argument('--files-only',action='store_true');args=parser.parse_args()
 m=json.loads((ROOT/MANIFEST).read_text());verify_group(m['new_files_sha256']);verify_group(m['frozen_files_sha256'])
 print(f"PASS 12A delta {len(m['new_files_sha256'])} archivos con hash + manifiesto; preservados {len(m['frozen_files_sha256'])}")
 if not args.files_only:
  base=git('rev-parse','--verify','5e1d697^{commit}').decode().strip()
  require(subprocess.run(['git','merge-base','--is-ancestor',base,'HEAD'],cwd=ROOT).returncode==0,'base normativa no es ancestro')
  allowed=set(m['new_files_sha256'])|set(m['entry_files_sha256'])|{MANIFEST}
  changed=git('diff','--name-only','-z','HEAD').decode().split('\0')
  other=git('ls-files','--others','--exclude-standard','-z').decode().split('\0')
  for p in set(changed+other)-{''}:
   require(p in allowed or re.fullmatch(r'spec/acceptance/runs/GF-CORE-12A-eligibility-(?:node|sql)-[0-9]{8}T[0-9]{6}Z\.txt',p) is not None,'ruta ajena '+p)
  print('PASS base GF-ARQ-002 y alcance Git')
 else:print('OBS archivos sin checkout Git; no verifica HEAD')
 print('ESTADO CORE-12A IN_PROGRESS; SQL pendiente; no aceptación de producción')
if __name__=='__main__':main()
