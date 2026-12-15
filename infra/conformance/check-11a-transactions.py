#!/usr/bin/env python3
"""Verify frozen sources, logs, candidate blueprint; no build, no network."""
import hashlib,json,subprocess,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
M='spec/GF-CORE-11A-capital-transactions-manifest.json'
def sha(p):return hashlib.sha256((ROOT/p).read_bytes()).hexdigest()
def require(ok,msg):
    if not ok:raise RuntimeError(msg)
def main():
    require(len(sys.argv)==2,'uso: check-11a-transactions.py SHA_MANIFIESTO')
    require(sha(M)==sys.argv[1],'manifiesto distinto')
    m=json.loads((ROOT/M).read_bytes())
    for group in ('new_files_sha256','dependencies_sha256','logs_sha256'):
        for p,h in m[group].items():require(sha(p)==h,'huella distinta: '+p)
        print('PASS',group,len(m[group]))
    require(sha('on-chain/plutus.json')==m['blueprint_sha256'],'blueprint distinto')
    subprocess.run([sys.executable,'-B',str(ROOT/'infra/conformance/check-11a-candidate.py'),m['candidate_manifest_sha256']],cwd=ROOT,check=True)
    print('PASS 11A candidato congelado; 7 JS, 25 Aiken, build, size')
    print('NEXT=PUBLICATION_REGISTRATION_PREFIX_SYNTHETIC')
    print('DEPLOYABLE=false')
    print('EXIT_CODE=0')
if __name__=='__main__':main()
