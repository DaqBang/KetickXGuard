#!/usr/bin/env bash
set -euo pipefail
[[ ${KX_TEST:-} == isolated && ${PG_CONTAINER:-} && ${KX_FACTOR_KEY:-} ]]
umask 077
work=$(mktemp -d)
export GNUPGHOME="$work"
network=kx-$(openssl rand -hex 8)
app="$network-app"
cleanup() {
  docker rm -f "$app" >/dev/null 2>&1 || true
  docker network disconnect "$network" "$PG_CONTAINER" || true
  docker network rm "$network" >/dev/null || true
  gpgconf --kill gpg-agent || true
  rm -rf "$work"
}
docker network create "$network" >/dev/null
trap cleanup EXIT
docker network connect --alias pg.railway.internal "$network" "$PG_CONTAINER"
sql() { docker exec -i "$PG_CONTAINER" psql -XqAt -v ON_ERROR_STOP=1 -U postgres -d "$1"; }
password=$(openssl rand -hex 32)
sql kx_ci <<SQL
CREATE ROLE kx_runtime LOGIN PASSWORD '$password';
REVOKE ALL ON DATABASE kx_ci FROM PUBLIC;
GRANT CONNECT ON DATABASE kx_ci TO kx_runtime;
SQL
sql kx_ci < hosting/grants.sql
export DATABASE_URL="postgresql://kx_runtime:$password@pg.railway.internal:5432/kx_ci"
export PORT=$((10000 + RANDOM)) ORIGIN=https://xguard.ketick.my
args=(--network "$network" -e DATABASE_URL -e KX_FACTOR_KEY -e PORT -e ORIGIN)
reject() {
  local status=0
  timeout 15 docker run --rm "${args[@]}" -e "$1" kx22 >"$work/error" 2>&1 || status=$?
  [[ $status == 1 ]] && grep -qx 'Invalid production configuration' "$work/error" || exit 1
}
reject ORIGIN=http://xguard.ketick.my
reject KX_FACTOR_KEY=
reject PORT=4010
reject DATABASE_URL=
echo "Configuration guards passed"
export KX_PASSWORD=$(openssl rand -hex 24)
docker run --rm "${args[@]}" -e KX_PASSWORD kx22 node --import tsx api/bootstrap.ts smoke
start() {
  docker run -d --name "$app" "${args[@]}" -p "127.0.0.1::$PORT" kx22 >/dev/null
  url=http://$(docker port "$app" "$PORT/tcp")
  for attempt in {1..60}; do
    if curl -fs --max-time 3 "$url/api/ready" | jq -e '.ready == true' >/dev/null; then
      curl -fsS "$url/" -o /dev/null
      return 0
    fi
    sleep 1
  done
  echo "Container readiness failed" >&2
  exit 1
}
start
[[ $(docker exec "$app" id -u) != 0 ]]
login() {
  printf '{"type":"login","login":"smoke","password":"%s"}' "$KX_PASSWORD" |
    curl -fsS --max-time 15 -H "Origin: $ORIGIN" -H 'Content-Type: application/json' \
      --data-binary @- -D "$work/headers" "$url/api/workspace" |
    jq -e '.role == "PLATFORM"' >/dev/null
  grep -Eiq '^set-cookie: kx_session=.*HttpOnly.*Secure.*SameSite=Strict' "$work/headers"
}
login
docker stop -t 15 "$app" >/dev/null
[[ $(docker wait "$app") == 0 ]]
docker rm "$app" >/dev/null
echo "Dynamic port, secure login and SIGTERM passed"

openssl rand -hex 32 > "$work/key"
gpg_opts=(--batch --pinentry-mode loopback --passphrase-file "$work/key" --no-symkey-cache)
docker exec "$PG_CONTAINER" pg_dump -U postgres -Fc -d kx_ci |
  gpg "${gpg_opts[@]}" --symmetric --cipher-algo AES256 -o "$work/db.gpg"
sql postgres <<'SQL'
CREATE DATABASE kx_restore OWNER kx_runner;
GRANT CONNECT ON DATABASE kx_restore TO kx_runtime;
SQL
gpg "${gpg_opts[@]}" --decrypt "$work/db.gpg" |
  docker exec -i "$PG_CONTAINER" pg_restore -U postgres --role=kx_runner --no-owner \
    --no-acl --single-transaction -d kx_restore
sql kx_restore < hosting/grants.sql
fingerprint() {
  docker exec "$PG_CONTAINER" pg_dump -U postgres --data-only --no-owner --no-acl "$1" |
    sed '/^\\restrict /d; /^\\unrestrict /d' | sha256sum
}
[[ $(fingerprint kx_ci) == "$(fingerprint kx_restore)" ]]
export DATABASE_URL=${DATABASE_URL%/*}/kx_restore
start
login
echo "Encrypted restore, data comparison and restored login passed"
docker exec "$app" node -e '
  const fs=require("node:fs");
  const pid=fs.readdirSync("/proc").find(p=> /^\d+$/.test(p) &&
    fs.readFileSync("/proc/"+p+"/cmdline","utf8").split("\0").includes("api/main.ts"));
  if (!pid) process.exit(1);
  process.kill(Number(pid),"SIGKILL")'
[[ $(timeout 20 docker wait "$app") == 1 ]]
docker logs "$app" 2>&1 | grep 'API exited unexpectedly' >/dev/null
echo "API failure stopped the container"
