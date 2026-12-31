// Only the throwaway, loopback-published Actions service is provisioned here.
import pg from "pg";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";

const url = new URL(process.env.DATABASE_URL);
assert.equal(process.env.KX_TEST, "isolated");
assert.equal(url.host, "127.0.0.1:55432");
assert.equal(url.pathname, "/kx_ci");
assert.equal(url.username, "kx_runner");
assert.match(url.password, /^[a-f0-9]{64}$/);
assert.equal(url.search, "");

const client = new pg.Client({ connectionString: url.href, connectionTimeoutMillis: 5000 });
await client.connect();
try {
  if (process.argv[2] === "ready") {
    const { rows } = await client.query("SELECT count(*) FROM pg_tables WHERE schemaname='public'");
    assert.equal(rows[0].count, "0", "Expected a fresh database");
  } else {
    const { rows } = await client.query(
      'SELECT migration_name, checksum, finished_at, rolled_back_at FROM "_prisma_migrations" ORDER BY migration_name'
    );
    const root = "prisma/migrations";
    const names = readdirSync(root, { withFileTypes: true })
      .filter(entry => entry.isDirectory()).map(entry => entry.name).sort();
    assert(names.length > 0);
    assert.deepEqual(rows.map(row => row.migration_name), names);
    for (const row of rows) {
      assert(row.finished_at && !row.rolled_back_at);
      const sql = readFileSync(root + "/" + row.migration_name + "/migration.sql");
      assert.equal(row.checksum, createHash("sha256").update(sql).digest("hex"));
    }
    console.log(rows.length, "completed migrations with matching checksums");
  }
} finally {
  await client.end();
}
