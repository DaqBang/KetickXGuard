import { strict as assert } from "node:assert";
import { db, hash, random } from "../api/db";
async function main() {
  assert.equal(process.env.KX_TEST, "isolated");
  const password = random(),
    login = "load-" + random().slice(0, 16);
  const org = await db.tenant.create({
    data: {
      name: login,
      seats: 1,
      expiresAt: new Date(Date.now() + 86400000),
      users: { create: { role: "OWNER", login, hash: await hash(password) } },
    },
  });
  let cookie = "";
  async function call(type: string, details: object = {}) {
    const r = await fetch("http://127.0.0.1:4010/api/workspace", {
      method: "POST",
      headers: {
        cookie,
        origin: "http://127.0.0.1:3000",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        type,
        actor: login,
        key: crypto.randomUUID(),
        ...details,
      }),
    });
    if (type === "login")
      cookie = r.headers.get("set-cookie")?.split(";")[0] || "";
    return { status: r.status, json: await r.json() };
  }
  assert.equal((await call("login", { login, password })).status, 201);
  const sku = "TEST";
  assert.equal(
    (
      await call("product", {
        sku,
        name: "Fixture",
        stock: 1,
        minimum: 0,
        price: 100,
      })
    ).status,
    201,
  );
  const shiftId = (await call("open", { opening: 0 })).json.shifts[0].id;
  const batch = await Promise.all(
    Array.from({ length: 4 }, () =>
      call("sale", {
        shiftId,
        items: [{ sku, price: 100, qty: 1 }],
        cash: 100,
        qr: 0,
        card: 0,
      }),
    ),
  );
  const statuses = batch.map((x) => x.status);
  console.log("Concurrent checkout HTTP results", statuses);
  assert.equal(statuses.filter((x) => x === 201).length, 1);
  assert(statuses.every((x) => [201, 409, 400].includes(x)));
  const where = { tenantId: org.id };
  assert.equal((await db.product.findFirstOrThrow({ where })).stock, 0);
  assert.equal(await db.journal.count({ where }), 1);
  assert.equal(
    await db.operation.count({ where: { ...where, kind: "sale" } }),
    1,
  );
  console.log(
    "PASS four concurrent checkouts, one remaining unit, one posting",
  );
}
main().finally(() => db.$disconnect());
