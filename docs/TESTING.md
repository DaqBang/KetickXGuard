# Testing KetickXGuard

Use Node.js 24. Run `npm test` at repository root for v6 and SQLite. The pilot uses port 18479. No npm install is needed there.

## Commercial tests on Linux

Use Bash, Docker, curl, jq, OpenSSL and Python 3. Use a clean shell without production bindings or dotenv files. Never point these commands at an existing database. Reserve loopback ports 55432, 4010 and 3000. The following starts a new disposable service for **each** suite. Run from repository root.

```bash
cd commercial
set -euo pipefail
unset MYINVOIS_SANDBOX_ID MYINVOIS_SANDBOX_SECRET
export NEXT_TELEMETRY_DISABLED=1 KX_TEST=isolated ORIGIN=http://127.0.0.1:3000
npm ci --no-audit --engine-strict
npm ls --all >/dev/null
npm audit --audit-level=high
npm audit --omit=dev --audit-level=high
npm run generate
npm run check
npm run build
npx --no-install playwright install --with-deps --only-shell chromium

for suite in integration browser; do
  (
    export POSTGRES_PASSWORD=$(openssl rand -hex 32)
    export KX_FACTOR_KEY=$(openssl rand -hex 32)
    export DATABASE_URL="postgresql://kx_runner:$POSTGRES_PASSWORD@127.0.0.1:55432/kx_ci"
    container=$(docker run -d --rm -p 127.0.0.1:55432:5432 \
      -e POSTGRES_USER=kx_runner -e POSTGRES_DB=kx_ci -e POSTGRES_PASSWORD postgres:17.12-bookworm)
    trap 'docker stop "$container" >/dev/null' EXIT
    unset POSTGRES_PASSWORD
    for attempt in {1..45}; do
      if docker exec "$container" pg_isready -h 127.0.0.1 -U kx_runner -d kx_ci; then break; fi
      sleep 1
    done
    node ci/database.mjs ready
    npx --no-install prisma validate
    npm run migrate
    npx --no-install prisma migrate status
    node ci/database.mjs verify
    bash ci/run.sh "$suite" bash ci/services.sh "$suite"
  )
done
```

The integration wrapper starts NestJS and runs commercial `npm test`. The browser wrapper also bootstraps a synthetic platform user, starts Next.js and runs `npm run e2e`. Both stop their servers on exit. Never reuse a test database or retain test keys. If running individual browser projects against an isolated fixture with the servers already up, supply the fixture's KX_ADMIN_PASSWORD via the environment and use `npm run e2e -- --project=390`. CI always runs all five widths.

## Troubleshooting

- Check for occupied ports and use the exact loopback ORIGIN. GET /api/ready on port 4010 and through port 3000 must return HTTP 200 with ready=true. Do not start a second copy of the API.
- If Prisma downloads fail, check trusted HTTPS access to binaries.prisma.sh. For Chromium check cdn.playwright.dev and its download redirects. Do not disable checksum or TLS validation. KX_CHROMIUM can point to a compatible local executable for diagnosis. CI uses Playwright's pinned browser.
- For migration failures inspect Prisma status and SQL history on a **new** test database. A duplicate platform account indicates a reused fixture. Do not reset a shared database.
- For audit failures review the dependency path and compatible patches. Preserve overrides and avoid forced upgrades. See [Phase 21](PHASE-21-CI.md) for the pg warning.
- Local test-results may contain sensitive synthetic session material. Keep raw traces private. Review commercial/reports for filtered evidence. Never upload a database or raw test directory.
