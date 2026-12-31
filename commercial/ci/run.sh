#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
log=$(mktemp)
trap 'rm -f "$log"' EXIT
step=$1
shift
code=0
SECONDS=0
if [[ $step == browser ]]; then
  # Browser failures may include form values. Only emit safe diagnostics.
  "$@" >"$log" 2>&1 || code=$?
  grep -E '^\[[0-9]+/[0-9]+\] \[[0-9]+\]' "$log" || true
else
  "$@" 2>&1 | tee "$log" || code=$?
fi
python3 ci/report.py "$step" "$log" "$code" "$SECONDS"
exit "$code"
