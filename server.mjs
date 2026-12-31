import { DatabaseSync } from "node:sqlite";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import {
  randomBytes,
  scryptSync,
  timingSafeEqual,
  createHash,
} from "node:crypto";
import { apply, fresh, clean, check } from "./app/domain.js";
import { homedir } from "node:os";
import { join } from "node:path";
process.umask(0o077);
const db = new DatabaseSync(
  process.env.DB || join(homedir(), "KetickXGuard.sqlite"),
);
db.exec(`CREATE TABLE IF NOT EXISTS companies(id INTEGER PRIMARY KEY,data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS users(name TEXT PRIMARY KEY, org INTEGER NOT NULL,role TEXT NOT NULL,salt TEXT,hash BLOB);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,name TEXT,expiry INTEGER);
CREATE TABLE IF NOT EXISTS requests(org INTEGER,key TEXT,signature TEXT,PRIMARY KEY(org,key));`);
const sql = (q) => db.prepare(q);
const random = () => randomBytes(32).toString("hex");
const digest = (t) => createHash("sha256").update(t).digest("hex");
const password = () => {
  const pw = process.env.KX_PASSWORD;
  check(pw?.length >= 12, "KX_PASSWORD perlu sekurang-kurangnya 12 aksara");
  return pw;
};
function transaction(fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
const [, , cmd, company, login, role = "owner"] = process.argv;
if (cmd === "add") {
  transaction(() => {
    check(["owner", "staff"].includes(role));
    const org = company.startsWith("#")
      ? Number(company.slice(1))
      : sql("INSERT INTO companies(data) VALUES(?)").run(
          JSON.stringify(fresh(company)),
        ).lastInsertRowid;
    check(!!sql("SELECT id FROM companies WHERE id=?").get(org));
    const salt = random();
    sql("INSERT INTO users VALUES(?,?,?,?,?)").run(
      clean(login),
      org,
      role,
      salt,
      scryptSync(password(), salt, 64),
    );
    console.log("Organisasi #" + org);
  });
  process.exit(0);
}
if (cmd === "import-stock") {
  check(company.startsWith("#"));
  const org = Number(company.slice(1));
  const input = JSON.parse(readFileSync(login, "utf8"));
  check(
    input.app === "KETICK_OS" && input.version === 1,
    "Format backup tidak sah",
  );
  const inventory = JSON.parse(input.data["ketick:inventory"]);
  check(
    inventory &&
      typeof inventory === "object" &&
      !Array.isArray(inventory) &&
      Object.keys(inventory).length,
  );
  transaction(() => {
    const s = JSON.parse(
      sql("SELECT data FROM companies WHERE id=?").get(org).data,
    );
    check(!s.products.length, "Import hanya untuk inventori kosong");
    for (const [key, p] of Object.entries(inventory)) {
      const sku = p.sku && p.sku !== "N/A" ? p.sku : "OLD-" + key;
      check(Number.isFinite(p.price));
      apply(
        s,
        {
          type: "product",
          name: p.name,
          sku,
          stock: p.stock,
          min: p.min_stock ?? 0,
          price: Math.round(p.price * 100),
        },
        { name: "Import v6", role: "owner" },
      );
    }
    sql("UPDATE companies SET data=? WHERE id=?").run(JSON.stringify(s), org);
    console.log(s.products.length, "produk");
  });
  process.exit(0);
}
if (cmd === "backup") {
  sql("VACUUM INTO ?").run(clean(company));
  process.exit(0);
}
check(!cmd, "Arahan tidak dikenali");
const port = Number(process.env.PORT || 8080);
const origin = process.env.ORIGIN || "http://127.0.0.1:" + port;
const secure = origin.startsWith("https://");
check(secure || origin === "http://127.0.0.1:" + port);
const assets = {
  "/": ["index.html", "text/html"],
  "/ui.js": ["ui.js", "text/javascript"],
  "/domain.js": ["domain.js", "text/javascript"],
  "/style.css": ["style.css", "text/css"],
};
const attempts = new Map();
createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'",
  );
  res.setHeader("X-Content-Type-Options", "nosniff");
  const send = (status, obj) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(obj));
  };
  try {
    if (req.method === "GET" && Object.hasOwn(assets, req.url)) {
      const [path, mime] = assets[req.url];
      res.setHeader("Content-Type", mime + "; charset=utf-8");
      return res.end(readFileSync(new URL("./app/" + path, import.meta.url)));
    }
    if (
      req.method !== "POST" ||
      req.url !== "/api" ||
      req.headers.origin !== origin ||
      req.headers["content-type"] !== "application/json"
    )
      return send(403, { error: "Akses ditolak" });
    let body = "";
    req.setEncoding("utf8");
    for await (const chunk of req) {
      body += chunk;
      check(body.length <= 32000);
    }
    const a = JSON.parse(body),
      now = Date.now();
    const sid = digest(
      req.headers.cookie?.match(/(?:^|; )kx=([a-f0-9]{64})/)?.[1] || "",
    );
    const cookie = (value, seconds) =>
      res.setHeader(
        "Set-Cookie",
        "kx=" +
          value +
          "; Path=/; HttpOnly; SameSite=Strict; Max-Age=" +
          seconds +
          (secure ? "; Secure" : ""),
      );
    if (a.type === "login") {
      const name = clean(a.name);
      for (const [key, v] of attempts) if (v.until <= now) attempts.delete(key);
      const v = attempts.get(name) || { count: 0, until: now + 300000 };
      if (++v.count > 8 || attempts.size > 2000)
        return send(429, { error: "Cuba lagi dalam lima minit" });
      attempts.set(name, v);
      const u = sql("SELECT * FROM users WHERE name=?").get(name);
      const hash = scryptSync(String(a.password), u?.salt || "unused", 64);
      if (!u || !timingSafeEqual(hash, u.hash))
        return send(401, { error: "Log masuk gagal" });
      attempts.delete(name);
      const t = random();
      sql("DELETE FROM sessions WHERE expiry<=? OR token=?").run(now, sid);
      sql("INSERT INTO sessions VALUES(?,?,?)").run(
        digest(t),
        name,
        now + 28800000,
      );
      cookie(t, 28800);
      return send(200, { ok: true });
    }
    if (a.type === "logout") {
      sql("DELETE FROM sessions WHERE token=?").run(sid);
      cookie("", 0);
      return send(200, { ok: true });
    }
    const user = sql(
      "SELECT users.name,org,role FROM users JOIN sessions USING(name) WHERE token=? AND expiry>?",
    ).get(sid, now);
    if (!user) return send(401, { error: "Sila log masuk" });
    const org = user.org;
    const state = transaction(() => {
      const s = JSON.parse(
        sql("SELECT data FROM companies WHERE id=?").get(org).data,
      );
      if (a.type === "read") return s;
      check(
        a.org === org && a.actor === user.name,
        "Sesi berubah. Muat semula.",
      );
      check(typeof a.key === "string" && /^[0-9a-f-]{36}$/.test(a.key));
      const existing = sql(
        "SELECT signature FROM requests WHERE org=? AND key=?",
      ).get(org, a.key);
      if (existing) {
        check(existing.signature === digest(body));
        return s;
      }
      if (a.version !== s.version)
        throw Error("Rekod berubah. Muat semula sebelum meneruskan.");
      apply(s, a, user, now);
      sql("UPDATE companies SET data=? WHERE id=?").run(JSON.stringify(s), org);
      sql("INSERT INTO requests VALUES(?,?,?)").run(org, a.key, digest(body));
      return s;
    });
    if (user.role !== "owner") {
      state.events = [];
      state.ledger = [];
    }
    send(200, { state, user });
  } catch (e) {
    send(400, {
      error:
        e.constructor === Error && !e.code ? e.message : "Permintaan gagal",
    });
  }
}).listen(port, "127.0.0.1", () => console.log(origin));
