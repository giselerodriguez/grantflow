#!/usr/bin/env python3
"""Verifica el delta de entrada a 12B.1 sin ejecutar ni repetir pruebas económicas."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess

ROOT = Path(__file__).resolve().parents[2]
MANIFEST = 'spec/GF-CORE-12B1-entry-manifest.json'

# Copias de trabajo históricas observadas en WSL el 2026-12-16.
# No se permite normalizar otras rutas ni modificar estas evidencias.
LEGACY_CRLF_SHA256 = {'spec/experiments/cardano/GF-CARDANO-012A-metrics.csv': '889440f9ed2ab52fe08a540db11fd2be6e143e6b10d8593ec7c0c16ad59c32dd', 'spec/experiments/cardano/GF-CARDANO-012C-metrics.csv': '0d37f7dc2af75425b1546a341324d485864420bf43dd80c48fb45aed6a97319e', 'spec/experiments/cardano/GF-CARDANO-012D-metrics.csv': 'b66d8123bd0ca8877f682a195868876296faad188f432dc256ec4c690a96dda5'}


def require(ok, msg):
    if not ok:
        raise SystemExit('FAIL ' + msg)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--files-only', action='store_true')
    args = parser.parse_args()
    m = json.loads((ROOT / MANIFEST).read_text())
    frozen, new = m['frozen_files_sha256'], m['new_files_sha256']
    require(not set(frozen) & set(new), 'manifiesto con rutas repetidas')
    if not args.files_only:
        require(git('rev-parse', 'HEAD').decode().strip() == m['base_commit'], 'HEAD diferente de base')
    exact = 0
    legacy = 0
    for path, expected in frozen.items():
        f = ROOT / path
        require(f.is_file() and not f.is_symlink(), 'archivo ausente o inválido ' + path)
        raw = f.read_bytes()
        if sha(raw) == expected:
            exact += 1
            continue
        require(not args.files_only and path in LEGACY_CRLF_SHA256,
                'hash ' + path)
        require(sha(raw) == LEGACY_CRLF_SHA256[path], 'hash CRLF histórico ' + path)
        committed = git('show', 'HEAD:' + path)
        require(sha(committed) == expected, 'hash de HEAD ' + path)
        require(b'\r\n' in raw and raw.replace(b'\r\n', b'\n') == committed,
                'contenido CRLF no equivalente ' + path)
        expected_attrs = [path, 'text', 'auto', path, 'eol', 'lf', path, 'filter', 'unspecified', '']
        for flags in ((), ('--cached',)):
            attrs = git('check-attr', *flags, '-z', 'text', 'eol', 'filter', '--', path)
            require(attrs.decode().split('\0') == expected_attrs, 'atributos Git ' + path)
        legacy += 1
        print('PASS CRLF histórico preservado; HEAD exacto: ' + path)
    for path, expected in new.items():
        f = ROOT / path
        require(f.is_file() and not f.is_symlink() and sha(f.read_bytes()) == expected, 'hash ' + path)
    print(f'PASS 12B.1 entrada: {len(frozen)} rutas de base preservadas; {len(new)} nuevas con hash + manifiesto')
    print(f'BASE: EXACT={exact}; CRLF_HISTORICO_VERIFICADO={legacy}')
    if not args.files_only:
        require(subprocess.run(['git', 'diff', '--cached', '--quiet'], cwd=ROOT).returncode == 0, 'staging no vacío')
        changed = set(git('diff', '--name-only', '-z', 'HEAD').decode().split('\0') + git('ls-files', '--others', '--exclude-standard', '-z').decode().split('\0')) - {''}
        expected = set(new) | {MANIFEST}
        require(expected <= changed, 'faltan rutas del delta')
        for path in changed - expected:
            require(re.fullmatch(r'spec/acceptance/runs/GF-CORE-12B1-evidence-guard-sql-[0-9]{8}T[0-9]{6}Z\.txt', path) is not None, 'ruta ajena ' + path)
        require(not (set(frozen) & changed), 'ruta de base modificada')
        print('PASS base y alcance Git; sin reemplazos ni eliminaciones')
    else:
        print('OBS sólo archivos, sin comprobación Git')
    print('ESTADO CORE-12A CLOSED_FUNCTIONAL_PROFILE; CORE-12B.1 IN_PROGRESS; SQL y CI pendientes')


if __name__ == '__main__':
    main()
