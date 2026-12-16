#!/usr/bin/env bash
# Compila fuera del repositorio y mide la familia sin publicar, firmar ni enviar.
set -euo pipefail
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)
MODE=${1:-}
case "$MODE" in
 build) [[ $# == 1 ]] ;;
 publication|registration) [[ $# == 2 ]] ;;
 *) echo 'Uso: run-11b-physical.sh build | publication WORKDIR | registration WORKDIR' >&2; exit 1 ;;
esac
LOG="$ROOT/spec/acceptance/runs/GF-CORE-11B-physical-wsl-$(date -u +%Y%m%dT%H%M%SZ).txt"
(set -o noclobber; : > "$LOG") || exit 1
fingerprint(){ (cd "$1" && { printf '%s\0' aiken.toml aiken.lock; find lib validators -type f -print0; } | LC_ALL=C sort -z | xargs -0 sha256sum | sha256sum | cut -d' ' -f1); }
run(){
  python3 "$ROOT/infra/conformance/check-11b-delta.py" || return 1
  SOURCE=$(fingerprint "$ROOT/on-chain") || return 1
  if [[ $MODE == build ]]; then
    WORK=$(mktemp -d "$HOME/grantflow-11b-physical-XXXXXXXX") || return 1
    echo "WORKDIR=$WORK"
    mkdir "$WORK/on-chain" || return 1
    cp -a "$ROOT/on-chain/"{aiken.toml,aiken.lock,lib,validators} "$WORK/on-chain/" || return 1
    if [[ -d "$ROOT/on-chain/build/packages" ]]; then mkdir "$WORK/on-chain/build" && cp -a "$ROOT/on-chain/build/packages" "$WORK/on-chain/build/" || return 1; fi
    [[ $(fingerprint "$WORK/on-chain") == "$SOURCE" ]] || return 1
    printf '%s\n' "$SOURCE" > "$WORK/source.sha256"
    printf 'SOURCE_SHA256=%s\n' "$SOURCE"
    (cd "$WORK/on-chain" && version=$(aiken --version) && printf '%s\n' "$version" && [[ "$version" == 'aiken v1.1.24+bacbeb3' ]] && aiken build) || return 1
    [[ $(fingerprint "$WORK/on-chain") == "$SOURCE" ]] || { echo 'Fuentes o lock modificados por build'; return 1; }
    SHA=$(sha256sum "$WORK/on-chain/plutus.json" | cut -d' ' -f1) || return 1
    printf '%s\n' "$SHA" > "$WORK/blueprint.sha256"
    ACTION=size
  else
    WORK=$(realpath -- "$2") || return 1
    [[ "$WORK" == "$HOME"/grantflow-11b-physical-* && -d "$WORK/on-chain" ]] || { echo 'WORKDIR incorrecto'; return 1; }
    [[ $(cat "$WORK/source.sha256") == "$SOURCE" && $(fingerprint "$WORK/on-chain") == "$SOURCE" ]] || { echo 'Fuentes distintas'; return 1; }
    SHA=$(cat "$WORK/blueprint.sha256") || return 1
    [[ $(sha256sum "$WORK/on-chain/plutus.json" | cut -d' ' -f1) == "$SHA" ]] || return 1
    ACTION=$MODE
  fi
  echo "BLUEPRINT_SHA256=$SHA"
  echo "ARTEFACTOS=$WORK"
  (cd "$ROOT/off-chain" && node experiments/core11b-physical-gate.mjs "$ACTION" "$WORK/on-chain/plutus.json" "$SHA" "$WORK")
}
set +e
run "$@" 2>&1 | tee -a "$LOG"
RC=$?
# El blueprint acreditado no se modifica, incluso ante fallo.
python3 "$ROOT/infra/conformance/check-11b-delta.py" 2>&1 | tee -a "$LOG"
CHECK=$?
if [[ $CHECK != 0 ]]; then RC=1; fi
echo "EXIT_CODE=$RC" | tee -a "$LOG"
sha256sum "$LOG"
exit "$RC"
