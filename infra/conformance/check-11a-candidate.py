#!/usr/bin/env python3
"""Verify only, no Aiken execution, no writes, no deployment."""
import hashlib, json, runpy, subprocess, sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
M='spec/GF-CORE-11A-capital-candidate-manifest.json'
def sha(p): return hashlib.sha256((ROOT/p).read_bytes()).hexdigest()
def require(ok,msg):
    if not ok: raise RuntimeError(msg)
def main():
    require(len(sys.argv)==2,'uso: check-11a-candidate.py SHA_MANIFIESTO')
    require(sha(M)==sys.argv[1],'manifiesto distinto')
    m=json.loads((ROOT/M).read_bytes())
    require(m['base_commit']=='de3286598fb8da77498a60100c813725adc5994e','base distinta')
    # Validate all entry and candidate bytes before running the previous verifier.
    for key in ('entry_files_sha256','new_files_sha256','historical_dependencies_sha256'):
        for p,h in m[key].items(): require(sha(p)==h,'huella distinta: '+p)
        print('PASS',key,len(m[key]))
    require(sha(m['entry_log']['path'])==m['entry_log']['sha256'],'log entrada distinto')
    lines=(ROOT/m['entry_log']['path']).read_text().splitlines()
    require(lines[-1]=='EXIT_CODE=0' and lines.count('EXIT_CODE=0')==1 and 'ℹ tests 7' in lines and 'ℹ pass 7' in lines and 'ℹ fail 0' in lines,'log de entrada no exitoso')
    runpy.run_path(str(ROOT/'infra/conformance/check-11a-entry.py'))['main']()
    # Reject unexpected untracked Aiken sources so compiler scope is reproducible.
    actual=subprocess.check_output(['git','ls-files','--others','--exclude-standard','-z','--','on-chain'],cwd=ROOT).decode().split('\0')
    actual={p for p in actual if p.endswith('.ak')}
    expected={p for p in m['new_files_sha256'] if p.startswith('on-chain/') and p.endswith('.ak')}
    require(actual==expected,'fuentes Aiken nuevas distintas: '+str(actual^expected))
    print('PASS GF-CORE-11A candidato; 25 tests Aiken pendientes de ejecucion')
    print('DEPLOYABLE=false')
    print('EXIT_CODE=0')
if __name__=='__main__':main()
