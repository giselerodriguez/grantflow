#!/usr/bin/env python3
"""Comprueba la colección exacta de tests y el resumen; no ejecuta Aiken."""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SUITES = {
    'state': ('gf_core11b_state_test', '', 42),
    'binding': ('gf_core11b_state_test', 'order_binding', 9),
    'lane': ('gf_core11b_state_test', 'lane_io', 1),
    'settlement': ('gf_core11b_settlement_test', '', 34),
    'capital': ('gf_core11b_capital_test', '', 20),
    'cleanup': ('gf_core11b_cleanup_test', '', 10),
    'cleanup_regression': ('gf_core11b_state_test', 'cleanup_', 2),
}


def require(ok, message):
    if not ok:
        raise ValueError(message)


BENCHES = {
    'family_one': ('gf_core11b_settlement_test', 'isolated_family_one'),
    'family_two': ('gf_core11b_settlement_test', 'isolated_family_two'),
    'family_constitution': ('gf_core11b_capital_test', 'isolated_family_constitution'),
    'family_expansion': ('gf_core11b_capital_test', 'isolated_family_expansion'),
    'policy_two': ('gf_core11b_settlement_test', 'isolated_policy_two'),
    'capital_follower_two': ('gf_core11b_settlement_test', 'isolated_capital_follower_two'),
    'financial_follower_two': ('gf_core11b_settlement_test', 'isolated_financial_follower_two'),
    'one': ('gf_core11b_settlement_test', 'isolated_one'),
    'two': ('gf_core11b_settlement_test', 'isolated_settlement'),
    'four': ('gf_core11b_settlement_test', 'isolated_four'),
    'eight': ('gf_core11b_settlement_test', 'isolated_eight'),
    'sixteen': ('gf_core11b_settlement_test', 'isolated_sixteen'),
    'extensive': ('gf_core11b_settlement_test', 'isolated_extensive'),
    'constitution': ('gf_core11b_capital_test', 'isolated_constitution'),
    'expansion': ('gf_core11b_capital_test', 'isolated_expansion'),
}
BASE_MEM, BASE_CPU = 42769399, 16413850611
LIMIT_MEM, LIMIT_CPU = 17500000, 10000000000  # histórico 11A, no consulta actual


def log_object(log):
    text = Path(log).read_text(encoding='utf-8')
    require('AIKEN_EXIT_CODE=0' in text.splitlines(), 'Aiken no termino correctamente')
    match = re.search(r'(?m)^\s*\{', text)
    require(match is not None, 'JSON ausente')
    return json.JSONDecoder().raw_decode(text[match.start():].lstrip())[0]


def check_bench(key, log):
    module, name = BENCHES[key]
    obj = log_object(log)
    benches = obj['benchmarks']
    require(len(benches) == 1, 'benchmark ausente o ambiguo')
    bench = benches[0]
    require(bench['name'] == name and bench['module'] == module, 'benchmark equivocado')
    measures = bench['measures']
    require([m['size'] for m in measures] == [0, 1], 'muestras incompletas')
    require(all(type(m[k]) is int and m[k] > 0 for m in measures for k in ('memory','cpu')), 'ExUnits invalidas')
    a,b = measures
    require((a['memory'],a['cpu']) == (b['memory'],b['cpu']), 'fixture determinista no reproducible')
    mem,cpu = a['memory'],a['cpu']
    print(f'OBS 11B {key}: memory={mem} cpu={cpu}; presupuesto histórico total: memoria={100*mem/LIMIT_MEM:.2f}% cpu={100*cpu/LIMIT_CPU:.2f}%')
    if key == 'two':
        print(f'COMPARACION MISMA ORDEN ECONOMICA VS ORIGINAL: memory_reduction={100*(1-mem/BASE_MEM):.2f}% cpu_reduction={100*(1-cpu/BASE_CPU):.2f}%')
        print(f'COMPARACION VS OPTIMIZADO: memory_reduction={100*(1-mem/28280192):.2f}% cpu_reduction={100*(1-cpu/10216094802):.2f}%')
    print('PRESUPUESTO_HISTORICO=' + ('EXCEDIDO' if mem > LIMIT_MEM or cpu > LIMIT_CPU else 'DENTRO_SOLO_PREDICADO'))
    print(f'PASS 11B benchmark {key}: medicion sintetica registrada; no acredita transaccion')


def check_sizes(suite, cases):
    expected = {'size_one':(1,1),'size_two':(2,1),'size_four':(4,4),'size_eight':(8,8),'size_sixteen':(16,16),'size_extensive':(2,1)} if suite == 'settlement' else {'size_capital_constitution':None,'size_capital_expansion':None}
    prefix = 'GF11B_SIZE' if suite == 'settlement' else 'GF11B_K_SIZE'
    for case in cases:
        title = case['title']
        if title not in expected:
            continue
        matches = [x for x in case.get('traces',[]) if x.startswith(prefix+':')]
        require(len(matches) == 1, f'traza de tamaños ausente/ambigua: {title}')
        values = [int(x.strip()) for x in matches[0].split(':',1)[1].split(',')]
        require(len(values) == (10 if suite == 'settlement' else 8) and all(x > 0 for x in values), f'tamaños invalidos: {title}')
        if suite == 'settlement':
            require(tuple(values[:2]) == expected[title], f'fixture distinto: {title}')
        require(values[-2] > values[-1], 'redeemer completo no mayor que compacto')
        print(f'OBS {title}: {matches[0]}')


def main():
    suite, log = sys.argv[1:]
    if suite.startswith('bench_'):
        check_bench(suite[6:],log)
        return
    module, prefix, count = SUITES[suite]
    src = (ROOT / f'on-chain/validators/{module}.ak').read_text(encoding='utf-8')
    expected = [x for x in re.findall(r'(?m)^test\s+([A-Za-z0-9_]+)\s*\(', src) if x.startswith(prefix)]
    require(len(expected) == len(set(expected)) == count, 'inventario de fuentes inesperado')
    obj = log_object(log)
    summary = {'total': count, 'passed': count, 'failed': 0, 'kind': {'unit': count, 'property': 0}}
    require(obj['summary'] == summary, f'resumen inesperado: {obj["summary"]}')
    require(len(obj['modules']) == 1, 'modulos inesperados')
    m = obj['modules'][0]
    require(m['name'] == module and m['summary'] == summary, 'modulo/resumen incorrecto')
    cases = m['tests']
    require(len(cases) == count and sorted(x['title'] for x in cases) == sorted(expected), 'nombres/conteos distintos')
    require(all(x['status'] == 'pass' for x in cases), 'test no aprobado')
    if suite in ('settlement','capital'):
        check_sizes(suite,cases)
    print(f'PASS 11B {suite}: {count}/{count}, nombres exactos')


if __name__ == '__main__':
    try:
        main()
    except (ValueError, KeyError, TypeError, OSError) as exc:
        print(f'FAIL 11B AIKEN LOG: {exc}', file=sys.stderr)
        sys.exit(1)
