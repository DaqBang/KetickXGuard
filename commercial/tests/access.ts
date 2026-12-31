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
  assert.equal(response.status, status, JSON.stringify(data));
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
  await platform("suspend", { id: tenant.id });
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
