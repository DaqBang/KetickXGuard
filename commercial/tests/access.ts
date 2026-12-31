import { localBrief } from "../api/brief";
import { reset } from "../api/reset";
import { TOTP } from "otpauth";
import { strict as assert } from "node:assert";
import { db, random, hash, digest } from "../api/db";
const origin = "http://127.0.0.1:3000";
const prefix = "test-" + random().slice(0, 12),
  password = random();
async function call(
  cookie: string,
  body: object,
  status = 201,
  source = origin,
) {
  const response = await fetch("http://127.0.0.1:4010/api/workspace", {
    method: "POST",
    headers: { origin: source, cookie, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  assert.equal(response.status, status, (body as {type:string}).type);
  return {
    data,
    cookie: response.headers.get("set-cookie")?.split(";")[0] || "",
  };
}
async function main() {
  assert.equal(process.env.KX_TEST, "isolated", "Use a disposable database");
  const encrypted = await hash(password);
  const [a, b] = await Promise.all(
    ["a", "b"].map((name) =>
      db.tenant.create({
        data: {
          name: prefix + name,
          seats: 3,
          expiresAt: new Date(Date.now() + 86400000),
          users: {
            create: [
              { login: prefix + name, role: "OWNER", hash: encrypted },
              {
                login: prefix + name + "staff",
                role: "STAFF",
                hash: encrypted,
              },
            ],
          },
        },
      }),
    ),
  );
  const read = { type: "read" };
  const login = (suffix: string) =>
    call("", { type: "login", login: prefix + suffix, password });
  await call("", read, 401);
  await call("", read, 403, "https://invalid.example");
  await call("", { type: "login", login: prefix + "a", password: random() }, 401);
  const owner = await login("a"),
    staff = await login("astaff"),
    other = await login("b");
  assert.equal(owner.data.users.length, 2);
  assert.equal(staff.data.users, undefined);
  assert.equal(staff.data.events, undefined);
  assert.equal(other.data.company, b.name);
  const scoped = await call(owner.cookie, { ...read, tenantId: b.id });
  assert.equal(scoped.data.company, a.name);
  assert(!JSON.stringify(scoped.data).includes(prefix + "b"));
  assert(!JSON.stringify(scoped.data).includes(encrypted));
  await call(
    other.cookie,
    { type: "revoke", actor: prefix + "b", ref: owner.data.sessions[0].ref },
    400,
  );
  const second = await login("a");
  const retailOwner = await login("a");
  const action = (type: string, payload: object = {}, status = 201) =>
    call(
      retailOwner.cookie,
      { type, actor: prefix + "a", key: crypto.randomUUID(), ...payload },
      status,
    );
  const sku = "CAM";
  await action("product", {
    sku,
    name: "Camera",
    price: 12500,
    stock: 3,
    minimum: 1,
  });
  const shiftId = (await action("open", { opening: 1000 })).data.shifts[0].id;
  const key = crypto.randomUUID();
  const sale = {
    key,
    shiftId,
    items: [{ sku, qty: 2, price: 12500 }],
    cash: 12000,
    card: 11000,
    qr: 2000,
  };
  await action("sale", { ...sale, cash: 0 }, 400);
  assert.equal((await action("sale", sale)).data.products[0].stock, 1);
  assert.equal((await action("sale", sale)).data.receipts.length, 1);
  await action("sale", { ...sale, key: crypto.randomUUID() }, 400);
  const reverse = { shiftId, reason: "Test", original: key };
  assert.equal((await action("void", reverse)).data.products[0].stock, 3);
  await action("refund", reverse, 409);
  const next = crypto.randomUUID();
  await action("sale", { ...sale, key: next });
  const close = await action("close", { shiftId, counted: 13000 });
  assert.equal(close.data.shifts[0].expected, 13000);
  const secondShift = (await action("open", { opening: 12000 })).data.shifts[0]
    .id;
  await action(
    "void",
    { ...reverse, shiftId: secondShift, original: next },
    400,
  );
  const refund = await action("refund", {
    ...reverse,
    shiftId: secondShift,
    original: next,
  });
  assert.equal(refund.data.products[0].stock, 3);
  assert.equal(refund.data.shifts[0].expected, 0);
  assert.equal(
    (
      await db.movement.aggregate({
        where: { tenantId: a.id, sku },
        _sum: { units: true },
      })
    )._sum.units,
    3,
  );
  console.log(
    "PASS checkout, split tender, idempotency, stock, shift reconciliation, void and full refund",
  );
  const purchaseId = crypto.randomUUID();
  await action("order", {
    key: purchaseId,
    sku,
    supplier: "Vendor",
    cost: 1000,
    qty: 2,
  });
  await action("receive", { purchaseId, sku, qty: 1, serials: ["A"] });
  await action("receive", { purchaseId, sku, qty: 1, serials: ["A"] }, 409);
  const incoming = await action("receive", {
    purchaseId,
    sku,
    qty: 1,
    serials: ["B"],
  });
  assert.equal(incoming.data.products[0].reserve, 2);
  await action("receive", { purchaseId, sku, qty: 1 }, 400);
  await action("transfer", { sku, from: "STORE", qty: 1 }, 400);
  await action("transfer", { sku, from: "STORE", qty: 2, serials: ["A", "B"] });
  await action("count", { sku, qty: 1, expected: 5, reason: "test" }, 400);
  await action("count", { sku, qty: 2, expected: 5, reason: "test" });
  const tracked = { ...sale, key: crypto.randomUUID(), shiftId: secondShift };
  await action("sale", tracked, 400);
  await action("sale", {
    ...tracked,
    items: [{ sku, price: 12500, qty: 2, serials: ["A", "B"] }],
  });
  const returned = await action("void", {
    shiftId: secondShift,
    original: tracked.key,
    reason: "Test",
  });
  assert.equal(returned.data.serials.length, 2);
  console.log(
    "PASS PO, partial receipt, duplicate serial, transfer, physical count and serial reversal",
  );
  const documentId = crypto.randomUUID();
  const invoice = (
    await action("quote", {
      key: documentId,
      name: "Shop",
      contact: "Test01",
      description: "Install",
      amount: 75000,
    })
  ).data.documents[0];
  const payKey = crypto.randomUUID();
  const deposit = { key: payKey, documentId, method: "BANK", amount: 25000 };
  await action("payment", deposit);
  assert.equal(
    (await action("payment", deposit)).data.documents[0].paid,
    25000,
  );
  assert.equal(
    (await action("invoice", { documentId })).data.documents[0].number,
    invoice.number,
  );
  await action("invoice", { documentId }, 400);
  await action("payment", { documentId, method: "BANK", amount: 50001 }, 400);
  await action("payment", { documentId, method: "QR", amount: 50000 });
  assert.equal(
    (await action("credit", { documentId, original: payKey, reason: "cancel" }))
      .data.documents[0].paid,
    50000,
  );
  await action(
    "credit",
    { documentId, original: payKey, reason: "duplicate" },
    409,
  );
  assert.equal((await call(other.cookie, read)).data.documents.length, 0);
  console.log(
    "PASS quote, invoice, deposit replay, overpayment guard and reversal",
  );
  const clientId = invoice.client.id;
  await action("follow", { clientId, day: "2027-01-08" });
  const shared = (await action("share", { clientId })).data;
  assert.equal(shared.documents[0].client.portalHash, undefined);
  const requestPortal = { type: "portal", token: shared.link };
  const customer = (await call("", requestPortal)).data;
  assert.equal(customer.documents[0].paid, 50000);
  assert.equal(customer.users, undefined);
  assert.equal(customer.documents[0].client, undefined);
  await call(
    other.cookie,
    { type: "share", actor: prefix + "b", clientId },
    409,
  );
  await action("unshare", { clientId });
  await call("", requestPortal, 403);
  console.log("PASS scoped read-only portal and revocation");
  const jobId = crypto.randomUUID();
  await action("schedule", {
    key: jobId,
    documentId,
    technician: prefix + "astaff",
    day: "2027-02-01",
  });
  const task = (type: string, fields: object = {}, status = 201) =>
    call(
      staff.cookie,
      {
        type,
        jobId,
        key: crypto.randomUUID(),
        actor: prefix + "astaff",
        ...fields,
      },
      status,
    );
  await task("start");
  await task("use", { sku, qty: 1, serials: ["A"] });
  const finished = await task("finish", {
    warranty: "2028-02-01",
    evidence: "Ref 1200",
    cost: 15500,
  });
  assert.equal(finished.data.jobs[0].stage, 2);
  assert.equal(finished.data.products[0].stock, 1);
  assert.equal((await call(other.cookie, read)).data.jobs.length, 0);
  await task("use", { sku, qty: 1, serials: ["B"] }, 400);
  console.log(
    "PASS assignment, stock issue, evidence, warranty, tenant and stage restrictions",
  );
  const snapshot = await call(retailOwner.cookie, read);
  const alert = snapshot.data.alerts.find(
    (e: { rule: string }) => e.rule === "repeated",
  );
  assert.equal(alert.count, 3);
  const adjustment = snapshot.data.alerts.find(
    (e: { rule: string }) => e.rule === "count",
  );
  assert.equal(adjustment.value, -3);
  await task("review", { id: alert.operationId, result: "blocked" }, 403);
  assert.equal(finished.data.alerts, undefined);
  await action("review", { id: alert.operationId, result: "checked" });
  await action("review", { id: alert.operationId, result: "again" }, 400);
  await action("close", { shiftId: secondShift, counted: 100 });
  assert.equal(
    (await call(retailOwner.cookie, read)).data.alerts[0].value,
    100,
  );
  console.log(
    "PASS 30-minute reversal alert, cashier variance and review lock",
  );
  assert.equal(snapshot.data.days.length, 7);
  assert.equal(snapshot.data.days[6].net, 0);
  assert.equal(snapshot.data.days[6].count, 3);
  await task("approve", { id: jobId }, 403);
  await action("approve", { id: jobId });
  await action("approve", { id: jobId }, 400);
  console.log("PASS net register reconciliation and owner-only approval");
  const rows = snapshot.data.ledger as {
    value: number;
    debit: string;
    credit: string;
  }[];
  const net = (name: string) =>
    rows.reduce(
      (v, r) =>
        v +
        (r.debit === name ? r.value : 0) -
        (r.credit === name ? r.value : 0),
      0,
    );
  assert(rows.every((r) => r.value > 0 && r.debit && r.credit && r.debit !== r.credit));
  const accounts = new Set(rows.flatMap((r) => [r.debit, r.credit]));
  assert.equal([...accounts].reduce((sum, account) => sum + net(account), 0), 0);
  assert.equal(net("Bank"), 0);
  assert.equal(net("Receivables"), 25000);
  assert.equal(net("Deposits"), 0);
  assert.equal(net("Inventory"), 2000);
  assert.equal(net("Sales"), 0);
  assert.equal(net("Service income"), -75000);
  const j = {
    day: "2025-01-01",
    value: 5000,
    debit: "Bank",
    credit: "Capital",
    memo: "Initial",
  };
  await action("journal", { ...j, credit: "Bank" }, 400);
  await action("journal", j);
  await action("seal", { day: j.day, balance: 4999 }, 400);
  await action("seal", { day: j.day, balance: 5000 });
  await action("journal", j, 400);
  console.log(
    "PASS ledger posting, deposit allocation, reversal, bank reconciliation and close lock",
  );
  await task("clockIn");
  await task("clockIn", {}, 409);
  await task("clockOut");
  const leave = (
    await task("leave", {
      start: "2027-02-05",
      end: "2027-02-06",
      reason: "Test",
    })
  ).data.leave[0];
  await task("decide", { id: leave.id, decision: "APPROVED" }, 403);
  await action("decide", { id: leave.id, decision: "APPROVED" });
  const pay = {
    employee: prefix + "astaff",
    month: "2027-01",
    gross: 200000,
    deductions: 15000,
    note: "Test",
  };
  await action("payroll", pay);
  await action("payroll", pay, 409);
  await action("payroll", { ...pay, employee: prefix + "a" });
  const own = (await call(staff.cookie, read)).data.payroll;
  assert.equal(own.length, 1);
  assert.equal(own[0].employee, pay.employee);
  assert.equal((await call(other.cookie, read)).data.payroll.length, 0);
  console.log(
    "PASS attendance, leave, payslip privacy and duplicate payroll guard",
  );
  assert.equal(snapshot.data.tasks.stock, 1);
  await action("brief", { consent: false }, 403);
  const summary = await localBrief(
    snapshot.data.tasks,
    "ms",
    "fixture",
    async (url, init) => {
      assert.equal(String(url), "http://127.0.0.1:11434/api/generate");
      assert(!String(init?.body).includes(prefix));
      assert(!String(init?.body).includes("Test01"));
      return Response.json({ response: "Semak inventori" });
    },
  );
  assert.equal(summary, "Semak inventori");
  console.log(
    "PASS automatic checks, explicit consent and mock local inference",
  );
  await call(second.cookie, {
    type: "revoke",
    actor: prefix + "a",
    ref: owner.data.sessions[0].ref,
  });
  await call(owner.cookie, read, 401);
  await call(second.cookie, { type: "logout" });
  await call(second.cookie, read, 401);
  await db.session.update({
    where: { id: digest(staff.cookie.split("=")[1]) },
    data: { expiresAt: new Date(0) },
  });
  await call(staff.cookie, read, 401);
  await db.tenant.update({
    where: { id: b.id },
    data: { expiresAt: new Date(0) },
  });
  await call(other.cookie, read, 403);
  await assert.rejects(db.audit.deleteMany({ where: { tenantId: a.id } }));
  console.log(
    "PASS identity, tenant scope, sessions, origin, role projection, expiry and audit",
  );
  await db.user.create({
    data: { role: "PLATFORM", login: prefix + "platform", hash: encrypted },
  });
  const admin = await login("platform");
  const platform = (type: string, fields: object, status = 201) =>
    call(admin.cookie, { actor: prefix + "platform", type, ...fields }, status);
  const fields = {
    name: prefix + "pilot",
    branchLimit: 1,
    seats: 2,
    days: 14,
    status: "TRIAL",
    login: prefix + "manager",
    password,
  };
  const created = await platform("create", fields);
  const tenant = created.data.companies.find(
    (c: { name: string }) => c.name === fields.name,
  );
  assert(tenant);
  await platform("create", fields, 409);
  assert.equal(await db.tenant.count({ where: { name: fields.name } }), 1);
  const manager = await login("manager");
  const operate = (type: string, login: string, status = 201) =>
    call(
      manager.cookie,
      { type, actor: fields.login, login, password },
      status,
    );
  await operate("invite", prefix + "cashier");
  await operate("invite", prefix + "another", 409);
  await operate("disable", prefix + "astaff", 400);
  const cashier = await login("cashier");
  await call(
    cashier.cookie,
    { actor: prefix + "cashier", type: "suspend", id: a.id },
    403,
  );
  await platform(
    "license",
    { id: tenant.id, status: "ACTIVE", days: 30, seats: 1 },
    409,
  );
  await operate("disable", prefix + "cashier");
  await call(cashier.cookie, read, 401);
  await operate("enable", prefix + "cashier");
  const branch = {
    type: "branch",
    actor: fields.login,
    name: "Location A",
    login: prefix + "branch",
    password,
  };
  const group = await call(manager.cookie, branch);
  assert.equal(group.data.branches.length, 2);
  const local = await login("branch");
  assert.equal(local.data.branches, undefined);
  assert.equal(local.data.users.length, 1);
  await call(manager.cookie, { ...branch, login: prefix + "branch2" }, 409);
  await call(local.cookie, { ...branch, actor: branch.login }, 403);
  await platform("suspend", { id: tenant.id });
  await call(local.cookie, read, 401);
  await call("", { type: "login", login: branch.login, password }, 403);
  console.log(
    "PASS branch isolation, cap, parent suspension and consolidated scope",
  );
  await call(manager.cookie, read, 401);
  await call("", { type: "login", login: fields.login, password }, 403);
  await platform("license", {
    id: tenant.id,
    status: "ACTIVE",
    days: 30,
    seats: 2,
  });
  assert.equal((await login("manager")).data.seats, 2);
  console.log(
    "PASS trial, duplicate rollback, seat limits, suspension, reactivation and staff permissions",
  );
  const account = await login("manager");
  const sec = (type: string, details: object) =>
    call(account.cookie, { type, actor: fields.login, ...details });
  const setup = await sec("enroll", { current: password });
  const generator = new TOTP({ secret: setup.data.secret });
  const code = generator.generate();
  const confirmed = await sec("confirm", { code });
  assert.equal(confirmed.data.mfa, true);
  assert(!confirmed.data.secret);
  assert(
    !JSON.stringify((await call(account.cookie, read)).data).includes(
      confirmed.data.recovery,
    ),
  );
  const signin = (code: string, status = 201) =>
    call("", { type: "login", login: fields.login, password, code }, status);
  await signin("", 401);
  await signin(code, 401);
  const nextCode = generator.generate({ timestamp: Date.now() + 30000 });
  const accepted = await signin(nextCode);
  await signin(nextCode, 401);
  const recovered = await signin(confirmed.data.recovery);
  const afterRecovery = await db.user.findUniqueOrThrow({ where: { login: fields.login } });
  assert.equal(afterRecovery.recovery, null);
  assert.equal(afterRecovery.factor, null);
  await call(accepted.cookie, read, 401);
  assert.equal(recovered.data.mfa, false);
  await call(account.cookie, read, 401);
  await assert.rejects(reset(fields.login, b.id, "TEST-123", password));
  await reset(fields.login, tenant.id, "TEST-123", password);
  await call(recovered.cookie, read, 401);
  const restored = await login("manager");
  const row = await db.user.findUniqueOrThrow({
    where: { login: fields.login },
  });
  assert.equal(row.recovery, null);
  const newPass = random();
  await call(restored.cookie, {
    type: "password",
    actor: fields.login,
    current: password,
    next: newPass,
  });
  await signin("", 401);
  await call("", { type: "login", login: fields.login, password: newPass });
  console.log(
    "PASS MFA confirmation, replay guard, one-time recovery, password change and session invalidation",
  );
}
main().finally(() => db.$disconnect());
