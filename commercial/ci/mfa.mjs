// Synthetic platform account only. Never log cookies, OTP material or response bodies.
import { TOTP } from "otpauth";
import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";

const [mode, url, file] = process.argv.slice(2);
assert.match(url, /^http:\/\/127\.0\.0\.1:\d+$/);
assert.equal(process.env.KX_TEST, "isolated");
const password = process.env.KX_PASSWORD;
let cookie = "";
async function call(type, fields) {
  const response = await fetch(url + "/api/workspace", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(15000),
    headers: { "content-type": "application/json", origin: process.env.ORIGIN, cookie },
    body: JSON.stringify({ type, actor: "smoke", ...fields }),
  });
  assert.equal(response.status, 201, type + " failed with HTTP " + response.status);
  if (type === "login") {
    const header = response.headers.get("set-cookie") || "";
    for (const flag of ["HttpOnly", "Secure", "SameSite=Strict"])
      assert(header.split("; ").includes(flag), "Missing " + flag);
    cookie = header.split(";")[0];
    assert(cookie.startsWith("kx_session="));
  }
  return response.json();
}

if (mode === "enroll") {
  const user = await call("login", { login: "smoke", password });
  assert.equal(user.role, "PLATFORM");
  const { secret } = await call("enroll", { current: password });
  const code = new TOTP({ secret }).generate();
  assert.equal((await call("confirm", { code })).mfa, true);
  writeFileSync(file, secret, { mode: 0o600, flag: "wx" });
} else {
  const secret = readFileSync(file, "utf8");
  const code = new TOTP({ secret }).generate({ timestamp: Date.now() + 30000 });
  assert.equal((await call("login", { login: "smoke", password, code })).mfa, true);
}
