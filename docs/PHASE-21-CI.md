# Phase 21 — Continuous integration

[CI runs](https://github.com/DaqBang/KetickXGuard/actions/workflows/ci.yml) · [Local testing](TESTING.md)

Pull requests into main, pushes to main and manual dispatch run on Ubuntu 24.04 with Node 24, read-only contents access, bounded jobs and cancellation by ref. The workflow has no deployment, environment secrets or Pages permissions. Review any changes to the workflow and test harness before running untrusted contributions.

| Required job | Evidence |
| --- | --- |
| Legacy Regression | Root npm test runs the v6 storage shim and the SQLite pilot with disposable data. No root dependencies or lockfile. |
| Commercial Typecheck | Frozen commercial install, Prisma client, API, tests, Playwright configuration and Next.js TypeScript checks. |
| Database & Integration Tests | Fresh PostgreSQL 17 service, empty public schema, Prisma validation, deploy, status and SQL file checksums against completed history. NestJS must return ready=true before tests. |
| Security Dependency Audit | Common credential signatures in tracked files, engine checks, dependency tree, unchanged manifest and lock, full and production npm audits. High and critical findings or registry errors fail the job. |
| Production Build | Production Next.js webpack build with no deployment. |
| Browser E2E Tests | Independent empty database and build, platform bootstrap, Chromium via Playwright, Next.js proxy and NestJS. |
| Final CI Status | All six results must equal success. A skipped prerequisite cannot pass the gate. |

Require **Final CI Status** in main's branch rules after it has run. Enable Actions and permit the pinned GitHub actions. Fork PRs may require maintainer review. The first manual dispatch requires the workflow on the default branch. No repository secrets, external accounts, live MyInvois or inference services are required.

## Coverage and boundaries

The existing access suite covers authentication, expiry, logout, revocation, TOTP replay, recovery and password reset, roles, branches, licenses and seats. It also exercises split tender, shift close, idempotency, stock limits, void/refund, receiving and serials, transfers, counts, invoice conversion, deposits, payment limits and reversal, CRM revocation, jobs, journal balances, period locks, Guardian, attendance, leave and payroll privacy. Added checks exercise wrong passwords, consumed recovery state, signed stock alerts, staff review denial and journal invariants. Recovery disables MFA, so testing removal of the stored recovery digest is important. The concurrency suite permits conflict or insufficient-stock responses and requires one sale, one journal and zero remaining stock. MyInvois transport and AI inference are mocked.

Each browser width runs a new company through platform login, registration, owner login, staff creation, product, checkout, receipt, offline queue and sync, PO and receipt, physical count, Guardian review, quote, deposit, invoice, portal revocation, service completion, theme, BM/EN and logout. Checks include named controls, navigation, page width, uncaught errors and API failures. Only the initial anonymous 401 and intentional offline sale transport failure are expected. These are Chromium viewport tests. Physical hardware, full accessibility, load, real provider certification and disaster recovery remain separate checks.

The npm cache uses the commercial lockfile. Browser and integration jobs have separate service containers because platform bootstrap requires no previous administrator. Only loopback port 55432 is published. The container initializes its superuser password from a kernel-generated UUID. Its local socket provisions a random test login with ownership of just the test database. Keys and passwords are ephemeral. A fresh deployment and checksum comparison do not prove upgrades from every historical schema.

Job summaries report durations and outcomes. Regression totals count executable suites, not assertions. After a fail-fast exit later scripts are counted as skipped. Browser totals count viewport journeys. Failure artifacts expire after seven days. Only summary files, build milestones, input-masked screenshots and filtered Playwright action traces are uploaded. Request data, raw logs, screenshots in traces, snapshots, source, field values and cookies are excluded. Automated pattern checks are limited. Review changes for other sensitive data.

## Compatibility

Keep the effect and mysql2 overrides. A Node deprecation trace with pg 8.23.1 identified Client.query called from Prisma 7.10.1 PgTransaction.performIO while the client was already busy. The warning is visible during integration testing. Recheck adapter support and run concurrency and rollback tests before considering pg 9, which removes this behavior. No driver upgrade or warning suppression is included.

Passing CI does not establish production readiness or compliance. The hold and manual checks in [RELEASE.md](RELEASE.md) still apply.
