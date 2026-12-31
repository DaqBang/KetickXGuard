import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
const dir = mkdtempSync(tmpdir() + "/guard-");
const env = {
  ...process.env,
  PORT: "18479",
  DB: dir + "/guard.sqlite",
  KX_PASSWORD: randomUUID(),
  ORIGIN: "",
};
const origin = "http://127.0.0.1:" + env.PORT;
const cli = (...args) =>
  execFileSync(process.execPath, ["server.mjs", ...args], { env });
let child;
try {
  cli("add", "A", "owner");
  cli("add", "#1", "staff", "staff");
  cli("add", "B", "other");
  child = spawn(process.execPath, ["server.mjs"], {
    env,
    stdio: ["ignore", "pipe", "inherit"],
  });
  await once(child.stdout, "data");
  async function call(cookie, a, status = 200) {
    const r = await fetch(origin + "/api", {
      method: "POST",
      headers: { origin, "content-type": "application/json", cookie },
      body: JSON.stringify(a),
    });
    const data = await r.json();
    assert.equal(r.status, status, JSON.stringify(data));
    return data.state || r.headers.get("set-cookie")?.split(";")[0];
  }
  const read = { type: "read" };
  await call("", read, 401);
  const login = (name) =>
    call("", { type: "login", name, password: env.KX_PASSWORD });
  const owner = await login("owner"),
    staff = await login("staff"),
    other = await login("other");
  const action = (version, type, payload = {}) => ({
    org: 1,
    actor: "owner",
    key: randomUUID(),
    version,
    type,
    ...payload,
  });
  const product = action(0, "product", {
    name: "Cam",
    sku: "A",
    stock: 5,
    price: 12000,
    min: 1,
  });
  await call(staff, { ...product, actor: "staff" }, 400);
  await call(other, { ...product, actor: "other" }, 400);
  await call(owner, product);
  assert.equal((await call(other, read)).products.length, 0);
  const file = dir + "/old.json";
  writeFileSync(
    file,
    JSON.stringify({
      app: "KETICK_OS",
      version: 1,
      data: {
        "ketick:inventory": JSON.stringify({
          old: { name: "Kabel", price: 1.25, stock: 10, sku: "N/A" },
        }),
      },
    }),
  );
  cli("import-stock", "#2", file);
  const migrated = (await call(other, read)).products[0];
  assert.equal(migrated.price, 125);
  assert.equal(migrated.sku, "OLD-OLD");
  const sale = action(1, "sale", {
    method: "QR",
    items: [{ id: 1, qty: 2 }],
    actor: "staff",
  });
  await call(
    staff,
    { ...sale, items: [...sale.items, { id: 99, qty: 1 }] },
    400,
  );
  assert.equal((await call(owner, read)).products[0].stock, 5);
  await call(staff, sale);
  assert.equal((await call(staff, sale)).sales.length, 1);
  await call(staff, { ...sale, key: randomUUID() }, 400);
  const cancel = action(2, "void", { id: 2, reason: "test" });
  await call(staff, { ...cancel, actor: "staff" }, 400);
  let s = await call(owner, cancel);
  assert.equal(s.products[0].stock, 5);
  assert.equal(s.ledger[0].value + s.ledger[1].value, 0);
  assert(s.events[0].alert);
  await call(owner, action(3, "review", { id: 3, reason: "OK" }));
  await call(
    owner,
    action(4, "job", {
      date: "2027-01-01",
      work: "Test",
      tech: "A",
      customer: "C",
      total: 5000,
    }),
  );
  await call(
    owner,
    action(5, "payment", { id: 5, method: "Bank", amount: 1500 }),
  );
  await call(
    owner,
    action(6, "payment", { id: 5, method: "Bank", amount: 3501 }),
    400,
  );
  assert.equal((await call(owner, read)).jobs[0].paid, 1500);
  await call(owner, { type: "logout" });
  await call(owner, read, 401);
  cli("backup", dir + "/copy.sqlite");
  console.log(
    "PASS sessions, roles, isolation, rollback, retry, stale data, reversal, alerts, deposits, backup",
  );
} finally {
  child?.kill();
  rmSync(dir, { recursive: true, force: true });
}
