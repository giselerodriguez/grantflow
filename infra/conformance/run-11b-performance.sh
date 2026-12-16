#!/usr/bin/env bash
# Una sola suite o benchmark por invocación. No firma, build ni red.
set -euo pipefail
if [ "$#" -ne 1 ]; then echo 'Uso: bash infra/conformance/run-11b-performance.sh CASO' >&2; exit 2; fi
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)
CASE=$1
MODE=aiken
case "$CASE" in
  state) FILTER='gf_core11b_state_test.{..}' ;;
  cleanup) FILTER='gf_core11b_cleanup_test.{..}' ;;
  binding) FILTER='gf_core11b_state_test.{order_binding}' ;;
  lane) FILTER='gf_core11b_state_test.{lane_io}' ;;
  settlement) FILTER='gf_core11b_settlement_test.{..}' ;;
  capital) FILTER='gf_core11b_capital_test.{..}' ;;
  bench_one) MODE=bench; FILTER='gf_core11b_settlement_test.{isolated_one}' ;;
  bench_two) MODE=bench; FILTER='gf_core11b_settlement_test.{isolated_settlement}' ;;
  bench_four) MODE=bench; FILTER='gf_core11b_settlement_test.{isolated_four}' ;;
  bench_eight) MODE=bench; FILTER='gf_core11b_settlement_test.{isolated_eight}' ;;
  bench_sixteen) MODE=bench; FILTER='gf_core11b_settlement_test.{isolated_sixteen}' ;;
  bench_extensive) MODE=bench; FILTER='gf_core11b_settlement_test.{isolated_extensive}' ;;
  bench_constitution) MODE=bench; FILTER='gf_core11b_capital_test.{isolated_constitution}' ;;
  bench_expansion) MODE=bench; FILTER='gf_core11b_capital_test.{isolated_expansion}' ;;
  bench_family_one) MODE=bench; FILTER='gf_core11b_settlement_test.{isolated_family_one}' ;;
  bench_family_two) MODE=bench; FILTER='gf_core11b_settlement_test.{isolated_family_two}' ;;
  bench_family_constitution) MODE=bench; FILTER='gf_core11b_capital_test.{isolated_family_constitution}' ;;
  bench_family_expansion) MODE=bench; FILTER='gf_core11b_capital_test.{isolated_family_expansion}' ;;
  bench_policy_two) MODE=bench; FILTER='gf_core11b_settlement_test.{isolated_policy_two}' ;;
  bench_capital_follower_two) MODE=bench; FILTER='gf_core11b_settlement_test.{isolated_capital_follower_two}' ;;
  bench_financial_follower_two) MODE=bench; FILTER='gf_core11b_settlement_test.{isolated_financial_follower_two}' ;;
  *) echo "Caso desconocido: $CASE" >&2; exit 2 ;;
esac
cd "$ROOT/on-chain"
LOG="$ROOT/spec/acceptance/runs/GF-CORE-11B-${MODE}-wsl-$(date -u +%Y%m%dT%H%M%SZ).txt"
# Reserva exclusiva; nunca sobrescribe evidencia de un intento anterior.
(set -o noclobber; : > "$LOG") || exit 1
set +e
(
  aiken --version || exit $?
  if [ "$MODE" = bench ]; then
    aiken bench --max-size 1 -m "$FILTER"
  else
    aiken check --deny -m "$FILTER"
  fi
) 2>&1 | tee -a "$LOG"
RC=$?
echo "AIKEN_EXIT_CODE=$RC" | tee -a "$LOG"
if [ "$RC" -eq 0 ]; then
  python3 "$ROOT/infra/conformance/check-11b-aiken-log.py" "$CASE" "$LOG" 2>&1 | tee -a "$LOG"
  RC=$?
fi
echo "EXIT_CODE=$RC" | tee -a "$LOG"
sha256sum "$LOG"
exit "$RC"
