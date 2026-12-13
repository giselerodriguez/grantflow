#!/usr/bin/env python3
"""GF-AUTH-PROVENANCE: conditional source argument + finite abstraction, not a ledger proof."""
import argparse
from collections import deque
from dataclasses import dataclass, replace
from hashlib import sha256
import json
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[2]
RUNS = ROOT / 'spec/experiments/allocation/runs'
DOCS = ROOT / 'spec/experiments/cardano'
NAME = 'GF-AUTH-PROVENANCE'

def digest(path):
    return sha256(Path(path).read_bytes()).hexdigest()

def read(path):
    return json.loads(Path(path).read_text())

def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT)

def emit(label, obj):
    print(label, json.dumps(obj, sort_keys=True, separators=(',', ':')))

@dataclass(frozen=True)
class Project:
    seed_used: bool = False
    root: str = 'absent'
    capital: str = 'absent'
    issued: bool = False
    live: bool = False
    closed: bool = False
    emissions: int = 0  # ghost history, not a datum

# Model only the protected projection. Foreign activity that never touches P is
# a stutter. Authentication of arbitrary addresses/tokens is not assumed.
POLICIES = ('p1', 'p2', 'foreign')
OPS = ('genesis', 'issue', 'close', 'retire', 'keep', 'observe')
ACTIONS = [(op, p, q) for op in OPS for p in range(2) for q in range(3)] + [('foreign-own', 0, 2)]

def step(state, action, mutant=None):
    op, p, q = action
    a = state[p]
    b = a
    if op == 'foreign-own':
        return state
    if op == 'genesis':
        if q != p or (a.seed_used and mutant != 'seed-replay'):
            return None
        b = replace(a, seed_used=True, root='capital' if mutant == 'genesis-address' else 'root')
    elif op == 'issue':
        if q != p or a.root != 'root' or a.live or ((a.closed or a.issued) and mutant != 'reissue'):
            return None
        b = replace(a, capital='root' if mutant == 'issue-address' else 'capital', issued=True, live=True, emissions=a.emissions+1)
    elif op == 'close':
        if q != p or a.root != 'root' or a.closed:
            return None
        b = replace(a, closed=True, root='capital' if mutant == 'close-address' else a.root)
    elif op == 'retire':
        if a.root != 'root' or not a.closed or not a.live:
            return None
        if q != p:
            if mutant == 'cross-retire' and q < 2 and state[q].capital == 'capital':
                return state  # event alone violates isolation
            return None
        if a.capital != 'capital':
            return None
        b = replace(a, capital='capital' if mutant == 'retire-retains-capital' else 'absent', live=False, closed=False if mutant == 'reopen' else a.closed)
    elif op == 'keep':
        if q != p or a.capital != 'capital':
            return None
        b = replace(a, capital='root' if mutant == 'keep-address' else a.capital)
    elif op == 'observe':
        if a.capital != 'capital':
            return None
        if q != p:
            if mutant == 'cross-observe' and q < 2 and state[q].root == 'root' and state[q].live:
                return state
            if mutant == 'foreign-observe' and q == 2:
                return state
            return None
        if a.root != 'root' or not a.live:
            return None
    else:
        raise AssertionError(op)
    out = list(state)
    out[p] = b
    return tuple(out)

def violation(before, action, after):
    op, p, q = action
    if op == 'genesis' and before[p].seed_used:
        return 'seed replay'
    if op != 'foreign-own' and p != q:
        return 'cross-instance accepted'
    for old, new in zip(before, after):
        if new.root != ('root' if new.seed_used else 'absent'):
            return 'root provenance'
        if new.capital != ('capital' if new.live else 'absent'):
            return 'capital provenance'
        if new.live and not new.issued:
            return 'live implies issued'
        if new.issued != (new.emissions == 1) or new.emissions > 1:
            return 'single lifetime issuance'
        if (old.seed_used and not new.seed_used) or (old.issued and not new.issued) or (old.closed and not new.closed):
            return 'monotonic history'
    if op == 'foreign-own' and before != after:
        return 'foreign affects protected projection'
    if before[1-p] != after[1-p]:
        return 'other instance modified'
    return None

def explore(mutant=None):
    start = (Project(), Project())
    paths = {start: []}
    queue = deque([start])
    accepted = rejected = 0
    while queue:
        state = queue.popleft()
        for action in ACTIONS:
            nxt = step(state, action, mutant)
            if nxt is None:
                rejected += 1
                continue
            accepted += 1
            bad = violation(state, action, nxt)
            trail = paths[state] + [[action[0], POLICIES[action[1]], POLICIES[action[2]]]]
            if bad:
                return {'violation': bad, 'trace': trail}
            if nxt not in paths:
                paths[nxt] = trail
                queue.append(nxt)
    return {'states': len(paths), 'accepted_edges': accepted, 'rejected_edges': rejected, 'actions_per_state': len(ACTIONS), 'violation': None}

def model():
    result = explore()
    assert result['states'] == 36 and result['violation'] is None, result
    mutations = {}
    for name in ('genesis-address', 'issue-address', 'keep-address', 'close-address', 'retire-retains-capital', 'cross-retire', 'cross-observe', 'foreign-observe', 'reopen', 'seed-replay', 'reissue'):
        witness = explore(name)
        assert witness['violation'], (name, witness)
        mutations[name] = witness
    emit('AUTH-PROVENANCE MODELO', result)
    emit('AUTH-PROVENANCE MUTACIONES', mutations)
    return result

def verify():
    mpath = DOCS / f'{NAME}-manifest.json'
    m = read(mpath)
    head = git('rev-parse', 'HEAD').decode().strip()
    assert git('rev-parse', 'HEAD^').decode().strip() == m['base_parent']
    assert git('log', '-1', '--format=%s').decode().strip() == m['base_message']
    assert not git('diff', '--name-only') and not git('diff', '--cached', '--name-only')
    basepath = RUNS / 'GF-AUTH-TX-local-summary.json'
    base = read(basepath)
    assert base['status'] == 'AUTH_NO_DESCRIPTOR_APPLIED_EXECUTION_VALIDATED_PROVENANCE_PENDING'
    assert base['base_commit'] == m['base_parent']
    assert base['manifest_sha256'] == m['base_tx_manifest_sha256']
    assert base['parameters_sha256'] == m['parameters_sha256']
    assert base['evaluated'] == 23 and base['accepted_legitimate'] == 12 and base['accepted_foreign_own_assets'] == 2
    assert base['adversarial_script_rejections_audited'] == 9 and base['remaining_unclassified_cases'] == 0
    assert base['original_runner_exit_codes'] == {'parameters':0,'p1':0,'p2':0,'isolation':3}
    for key in ('descriptor_replicated','inductive_provenance_proven','ledger_phase1','architecture_selected','deployable','signed','submitted'):
        assert base[key] is False, key
    assert base['actual_script_execution_validated'] is True
    assert base['candidate_blueprint_sha256'] == m['blueprint_sha256'] == digest(ROOT / 'on-chain/plutus.json')
    txmanifest = DOCS / 'GF-AUTH-TX-manifest.json'
    assert digest(txmanifest) == m['base_tx_manifest_sha256']
    assert base['sources'] == read(txmanifest)['new_files']
    assert digest(ROOT / base['parameters_path']) == m['parameters_sha256']
    closure = set(base['sources']) | {str(txmanifest.relative_to(ROOT)), str(basepath.relative_to(ROOT)), base['parameters_path'], 'spec/experiments/.gitattributes'} | {x['path'] for x in base['logs'].values()}
    assert len(closure) == 11
    assert set(git('diff-tree','--no-commit-id','--name-only','-r','HEAD').decode().splitlines()) == closure
    for p in closure:
        assert git('show', f'HEAD:{p}') == (ROOT / p).read_bytes(), p
    for p,h in m['base_files_sha256'].items():
        assert digest(ROOT / p) == h, p
    for p,h in m['new_files'].items():
        assert digest(ROOT / p) == h, p
    for p,h in base['sources'].items():
        assert digest(ROOT / p) == h, p
    for e in base['logs'].values():
        assert digest(ROOT / e['path']) == e['sha256']
    authpath = RUNS / 'GF-AUTH-local-summary.json'
    assert digest(authpath) == m['auth_summary_sha256']
    auth = read(authpath)
    for p,h in auth['sources'].items():
        assert digest(ROOT / p) == h, p
    for e in auth['logs'].values():
        assert digest(ROOT / e['path']) == e['sha256']
    actual = set(git('ls-files','--others','--exclude-standard').decode().splitlines())
    expected = set(m['new_files']) | {str(mpath.relative_to(ROOT))}
    # The shell's tee creates an empty log before execution: allow only one such file.
    extra = actual - expected
    assert expected <= actual and len(extra) <= 1, (actual, expected)
    for p in extra:
        assert p.startswith('spec/experiments/allocation/runs/GF-AUTH-PROVENANCE-audit-') and p.endswith('.txt'), p
        assert (ROOT / p).stat().st_size == 0, p
    emit('AUTH-PROVENANCE BASE', {'commit':head,'summary_sha256':digest(basepath),'manifest_sha256':digest(mpath),'source_pins':len(m['base_files_sha256']),'new_files':len(m['new_files']),'historical_evaluations_reexecuted':0})

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--model-only', action='store_true')
    args = parser.parse_args()
    if not args.model_only:
        verify()
    model()
    emit('AUTH-PROVENANCE ALCANCE', {'abstract_model_invariant_verified':True,'source_argument_conditional':not args.model_only,'ledger_phase1':False,'inductive_provenance_proven':False,'full_product_equivalence':False,'descriptor_replicated':False,'architecture_selected':False,'deployable':False,'model_only':args.model_only})
