#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
[[ ${KX_TEST:-} == isolated && $ORIGIN == http://127.0.0.1:3000 ]]
[[ $DATABASE_URL =~ ^postgresql://[^/]+@127\.0\.0\.1:55432/kx_ci$ ]]
[[ $KX_FACTOR_KEY =~ ^[a-f0-9]{64}$ ]]
unset MYINVOIS_SANDBOX_ID MYINVOIS_SANDBOX_SECRET
pids=()
cleanup() {
  for pid in "${pids[@]}"; do kill "$pid" 2>/dev/null || true; done
  wait || true
}
trap cleanup EXIT
trap 'exit 130' INT TERM
ready() {
  for attempt in {1..45}; do
    kill -0 "$1" || return 1
    if curl -fs --max-time 2 "$2/api/ready" | jq -e '.ready == true' >/dev/null; then
      return 0
    fi
    sleep 1
  done
  echo "Readiness timed out for $2" >&2
  return 1
}
node --import tsx api/main.ts &
pids+=("$!")
ready "${pids[0]}" http://127.0.0.1:4010
case "$1" in
  integration) npm test ;;
  browser)
    password=$(openssl rand -hex 32)
    if [[ ${GITHUB_ACTIONS:-} == true ]]; then echo "::add-mask::$password"; fi
    KX_PASSWORD="$password" npm run bootstrap -- platform
    node node_modules/next/dist/bin/next start web -H 127.0.0.1 &
    pids+=("$!")
    ready "${pids[1]}" "$ORIGIN"
    KX_ADMIN_PASSWORD="$password" npm run e2e
    ;;
  *) exit 2 ;;
esac
