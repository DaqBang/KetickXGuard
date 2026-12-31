#!/usr/bin/env bash
set -euo pipefail
[[ ${GITHUB_ACTIONS:-} == true ]]
password=$(openssl rand -hex 32)
factor=$(openssl rand -hex 32)
echo "::add-mask::$password"
echo "::add-mask::$factor"
export DATABASE_URL="postgresql://kx_runner:$password@127.0.0.1:55432/kx_ci"
docker exec -i "$PG_CONTAINER" psql -v ON_ERROR_STOP=1 -U postgres -d postgres <<SQL
CREATE ROLE kx_runner LOGIN PASSWORD '$password';
CREATE DATABASE kx_ci OWNER kx_runner;
SQL
node ci/database.mjs ready
npx --no-install prisma validate
npm run generate
npm run migrate
npx --no-install prisma migrate status
node ci/database.mjs verify
printf 'DATABASE_URL=%s\nKX_FACTOR_KEY=%s\n' "$DATABASE_URL" "$factor" >> "$GITHUB_ENV"
