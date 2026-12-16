#!/usr/bin/env python3
"""Integridad pre-pruebas; no ejecuta campañas ni modifica archivos/Git."""
from pathlib import Path
import hashlib
import json
import subprocess
import re
import sys

ROOT = Path(__file__).resolve().parents[2]
MANIFEST = 'spec/GF-CORE-11B-delta-manifest.json'
BASE = '610e57195ea5082f5d2f9ac7c94e010712c8e5e7'
SUMMARY = 'spec/acceptance/runs/GF-CORE-11A-local-summary.json'
BLUEPRINT = 'dcf41f1931e060314dbda8dcc1b3f1de357fac73b4d9b6ff5074519fe502f084'
ARCHIVE = 'spec/acceptance/artifacts/GF-CORE-11A/plutus.json'


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def digest(rel):
    p = ROOT / rel
    require(p.is_file() and not p.is_symlink() and p.resolve().is_relative_to(ROOT), f'Archivo inválido: {rel}')
    return hashlib.sha256(p.read_bytes()).hexdigest()


def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT)


def verify(mapping):
    for path, expected in mapping.items():
        require(digest(path) == expected, f'SHA-256 no coincide: {path}')
    return len(mapping)


def main():
    manifest = json.loads((ROOT / MANIFEST).read_text(encoding='utf-8'))
    require(manifest['base_commit'] == BASE and git('rev-parse', 'HEAD').decode().strip() == BASE, 'HEAD distinto de 11A cerrado')
    require(not git('diff', 'HEAD', '--name-only', '-z'), 'Cambios versionados ajenos o stage pendiente')
    require(not git('diff', '--cached', '--name-only', '-z'), 'Índice no vacío')
    new = set(manifest['new_files_sha256']) | {MANIFEST}
    untracked = {x.decode() for x in git('ls-files', '--others', '--exclude-standard', '-z').split(b'\0') if x}
    allowed = re.compile(r'spec/acceptance/runs/GF-CORE-11B-(?:causal|aiken|bench|physical)-wsl-\d{8}T\d{6}Z\.txt\Z')
    require(new <= untracked, 'Alguna ruta nueva falta o ya está versionada/ignorada: ' + str(sorted(new-untracked)))
    require(not {p for p in untracked-new if not allowed.fullmatch(p)}, 'Archivos no versionados ajenos al delta')
    n = verify(manifest['new_files_sha256'])
    d = verify(manifest['frozen_dependencies_sha256'])
    require(digest(ARCHIVE) == BLUEPRINT and digest('on-chain/plutus.json') == BLUEPRINT, 'Blueprint activo/archivado no es el de 11A; no continuar')
    require(digest(SUMMARY) == manifest['base_summary_sha256'], 'Resumen 11A distinto')
    s = json.loads((ROOT / SUMMARY).read_text(encoding='utf-8'))
    ns = verify(s['sources_sha256'])
    nl = verify(s['logs_sha256'])
    require(s['cumulative_distinct_tests_accredited'] == 649 and s['cumulative_sql_control_groups_accredited'] == 50, 'Contadores base distintos')
    require(s['deployable'] is False and s['sp_cardano_validated'] is False, 'Alcance base inválido')
    print(f'PASS 11B DELTA {n} archivos con hash + manifiesto; dependencias {d}; 11A fuentes {ns}, logs {nl}')
    print(f'PASS 11A BLUEPRINT PRESERVADO {BLUEPRINT}')
    print('ESTADO CORE-11B IN_PROGRESS; no aceptación, no despliegue; HEAD intacto')


if __name__ == '__main__':
    try:
        main()
    except (RuntimeError, KeyError, ValueError, OSError, subprocess.CalledProcessError) as exc:
        print(f'FAIL 11B DELTA: {exc}', file=sys.stderr)
        sys.exit(1)
