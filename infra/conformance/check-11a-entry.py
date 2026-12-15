#!/usr/bin/env python3
"""Entrada CORE-11A: verifica evidencia anterior; no ejecuta ni acredita Cardano."""
import hashlib, json, subprocess
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
BASE='de3286598fb8da77498a60100c813725adc5994e'
SUMMARY='spec/acceptance/runs/GF-CORE-10C-local-summary.json'
LOG='spec/acceptance/runs/GF-CORE-10C-final-vector-20261215T052806Z.txt'
HIST='spec/experiments/allocation/runs/GF-FIX-005B4B4C-local-summary.json'
FILES = {'spec/GF-ARQ-001.md': '339acbc8a10752e9a9a9d2f56853b396a811e58274d9640ba377e9d82ba33764', 'spec/GF-ECON-001.md': 'b56c860e2c4f0aeec0fd4e5738233e9a785f601875610fe6cfcbb9293ac89c23', 'spec/GF-ECON-002.md': '85fc778548e769fe71837e6ce649c4e6654db8020fc8bd468ad0cbde6ec74396', 'spec/GF-CORE-09C-profile.json': 'fea3ed38fb33891fd9bb4201c4ed9a7860e6274f2db44e65cc59d0aff7eee8ef', 'off-chain/conformance/dual-vector.mjs': '51e5f87466587427d0d926abc51d510b324e12e5bf0848666a37b5b0a31927f4', 'on-chain/lib/grantflow/dual_split_capital.ak': 'f05fa7d6af321b954fc758f669114d3221b74caff15f31740b255ad5fd53d59b', 'on-chain/lib/grantflow/dual_split_capital_link.ak': 'beab657708d1dfd4a40a7d2dff63101fa09debaa53723bbd0231ce478fd0fbd3', 'on-chain/lib/grantflow/dual_settlement.ak': 'a1f9baf1773229d6e58272678388168e5fc24ea342be593c778e689662528f6d', 'on-chain/lib/grantflow/dual_split_retirement.ak': '57767932c0eb47e9925c708f01e2a58996faacb526548e05d4cf39a4a1a658a7', 'on-chain/validators/identity_dual_cleanup_probe.ak': 'a71b0dfd260896b61c44ff7148d183134593820183c9d22ee31a51cfd440145c', 'on-chain/validators/custody_dual_cleanup_probe.ak': 'a0f8022b0cc8bdd24b275df9e8a1cba34b629b307e2ad625546143c409aee445', 'spec/experiments/allocation/runs/GF-FIX-005B4B4C-local-summary.json': '27d502a0fa8db6f2062c52041084ba238612e4e863fa73a4c32db1cbcd2a6d41', 'spec/experiments/cardano/GF-FIX-005B4B4C.md': '897cf01ef5e4691755c036655417fca755bf42d92033dc6e2c3abb918081533a'}

def require(ok,msg):
    if not ok: raise RuntimeError(msg)
def git(*a): return subprocess.check_output(['git',*a],cwd=ROOT)
def sha(b): return hashlib.sha256(b).hexdigest()
def checked(p,h,tracked=True):
    b=(ROOT/p).read_bytes();require(sha(b)==h,'huella distinta: '+p)
    if tracked: require(git('show','HEAD:'+p)==b,'bytes distintos de HEAD: '+p)
    return b

def main():
    require(git('rev-parse','HEAD').decode().strip()==BASE,'HEAD distinto de CORE-10C')
    subprocess.run(['git','diff','--quiet','HEAD','--'],cwd=ROOT,check=True)
    summary=json.loads(checked(SUMMARY,'e9aee4c57ceef6895698a95c1e263d87ca874dbda547931926eb9e02c6e3c173'))
    require(summary['cumulative_distinct_tests_accredited']==614 and summary['cumulative_sql_control_groups_accredited']==50,'contadores de cierre distintos')
    log=checked(LOG,'a232504de58112763dcefcc343fb557ac404eefabcfe03431316fd9e1db9ab66',False).decode().splitlines()
    require(log[-1]=='EXIT_CODE=0' and log.count('EXIT_CODE=0')==1,'regresion no exitosa')
    require([l for l in log if l.startswith('PASS checkpoint ')]==[f'PASS checkpoint {i}/12' for i in range(1,13)],'checkpoints distintos')
    for s in ['CLOCK_MODE=Logical','MIGRATIONS=001,002,003,004','PASS CORE-10 vector dual 12/12 sobre migraciones 001-004','PASS 10C contenedor y volumen descartables eliminados']:
        require(s in log,'falta '+s)
    print('PASS CORE-10 congelado; regresion 12/12; sin pruebas nuevas acreditadas')
    for p,h in FILES.items(): checked(p,h)
    print('PASS fuentes y contratos historicos:',len(FILES))
    hist=json.loads((ROOT/HIST).read_bytes())
    require(hist['status']=='TERMINAL_CONTROL_REJECTED_ECONOMIC_CHARACTERIZATION_COMPLETE','estado historico distinto')
    require(hist['verdict']['next']=='REDISTRIBUTION_WITHOUT_NEW_RETIREMENT_CREDENTIAL','direccion historica distinta')
    require(hist['deployable'] is False and hist['architecture_selected'] is False,'promocion historica indebida')
    print('PASS antecedente B4B4C preservado; candidato historico NO desplegable')
    print('NEXT=CORE-11A (implementacion y medicion pendientes)')
    print('EXIT_CODE=0')
if __name__=='__main__': main()
