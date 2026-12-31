import { fresh, apply, stages } from "./domain.js";
const demo = document.documentElement.hasAttribute("data-demo");
const root = document.querySelector("#root"),
  toast = document.querySelector("output");
let state,
  user,
  page = "Ringkasan",
  cart = [],
  busy = false,
  timer,
  documentView;
const esc = (v) =>
  String(v)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const rm = (n) =>
  "RM " +
  (n / 100).toLocaleString("en-MY", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const day = (t) => new Date(t + 28800000).toISOString().slice(0, 10);
const stamp = (t) =>
  new Date(t).toLocaleString("ms-MY", {
    timeZone: "Asia/Kuala_Lumpur",
    dateStyle: "short",
    timeStyle: "short",
  });
const brand =
  '<div class="brand"><svg viewBox="0 0 32 36" fill="none" stroke="currentColor" stroke-width="3"><path d="M16 2 29 7V18Q28 27 16 34Q4 27 3 18V7Z"/><path d="m10 12 12 12m0-12L10 24"/></svg>KetickXGuard</div>';
const field = (name, label, type = "text", attr = "") =>
  `<label>${label}<input required maxlength="120" name="${name}" type="${type}" ${attr}></label>`;
const price = (name, label, max = 999999.99) =>
  field(name, label, "number", `min=".01" step=".01" max="${max}"`);
const method =
  '<label>Kaedah bayaran<select name="method"><option>Tunai</option><option>QR</option><option>Kad</option><option>Bank</option></select></label>';
const btn = (name, op, id = "", cls = "") =>
  `<button type="button" class="${cls}" data-op="${op}" data-id="${id}">${name}</button>`;
const form = (type, fields, title, id = "") =>
  `<form data-type="${type}" data-id="${id}">${fields}<button class="primary">${title}</button></form>`;
const panel = (title, body) =>
  `<section><h2>${title}</h2>${body || "<small>Belum ada rekod.</small>"}</section>`;
const row = (a, b = "") => `<div class="row"><div>${a}</div>${b}</div>`;
const split = (a, b) =>
  `<div class="split"><div class="stack">${a}</div><div class="stack">${b}</div></div>`;
const owner = () => user.role === "owner";
function message(msg) {
  toast.textContent = msg;
  toast.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => (toast.hidden = true), 4500);
}
function login() {
  state = user = null;
  cart = [];
  page = "Ringkasan";
  documentView = null;
  root.innerHTML = `<div class="login stack">${brand}<h2>Log masuk</h2>${form("login", field("name", "Nama pengguna") + field("password", "Kata laluan", "password"), "Teruskan")}</div>`;
}
function seed() {
  user = { name: "Azlan", role: "owner", org: 1 };
  state = fresh("Sinar CCTV & Servis");
  const add = (action, days = 0) =>
    apply(state, action, user, Date.now() - days * 86400000);
  [
    ["CAM-02", "Kamera IP 2MP", 18500, 24],
    ["NVR-04", "Perakam 4 saluran", 42000, 12],
    ["SD-64", "Kad memori 64GB", 4900, 3],
    ["CAT-6", "Kabel rangkaian 10m", 2800, 19],
  ].forEach(([sku, name, price, stock]) =>
    add({ type: "product", sku, name, price, stock, min: 3 }, 8),
  );
  [2, 1, 4, 3, 1, 3, 2].forEach((qty, i) =>
    add(
      {
        type: "sale",
        method: "QR",
        items: [
          { id: 1, qty },
          { id: 2, qty: 1 },
        ],
      },
      6 - i,
    ),
  );
  add({ type: "sale", method: "Tunai", items: [{ id: 4, qty: 1 }] });
  add({ type: "void", id: 12, reason: "Item tersalah pilih" });
  add({
    type: "job",
    customer: "Kedai Contoh",
    tech: "Pasukan A",
    work: "Pasang 4 kamera",
    total: 160000,
    date: day(Date.now() + 86400000),
  });
  add({ type: "advance", id: 14 });
  add({ type: "payment", id: 14, amount: 40000, method: "Bank" });
  cart = [];
  page = "Ringkasan";
  documentView = null;
}
async function request(a) {
  const r = await fetch("/api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(a),
  });
  const data = await r.json();
  if (r.status === 401) login();
  if (!r.ok) throw Error(data.error);
  return data;
}
async function execute(a) {
  if (busy) return;
  busy = true;
  try {
    if (a.type === "logout") {
      if (demo) seed();
      else {
        await request(a);
        login();
        return;
      }
    } else if (demo) {
      if (a.type !== "read") state = apply(structuredClone(state), a, user);
    } else {
      if (a.type === "login") {
        await request(a);
        a = { type: "read" };
      }
      const data = await request({
        ...a,
        key: crypto.randomUUID(),
        actor: user?.name,
        org: user?.org,
        version: state?.version,
      });
      if (user && (data.user.name !== user.name || data.user.org !== user.org))
        cart = [];
      state = data.state;
      user = data.user;
    }
    if (a.type === "sale") {
      cart = [];
      page = "Jualan";
      documentView = { kind: "sale", id: state.sales[0].id };
    } else documentView = null;
    render();
    if (!["read", "logout"].includes(a.type))
      message(demo ? "Dikemas kini dalam demo" : "Rekod disimpan");
  } catch (e) {
    message(
      e instanceof TypeError
        ? "Sambungan gagal. Muat semula dan semak rekod sebelum cuba lagi."
        : e.message,
    );
  } finally {
    busy = false;
  }
}
function products(pos = false, low = false) {
  return state.products
    .filter((p) => !low || p.stock <= p.min)
    .map((p) =>
      row(
        `<b>${esc(p.name)}</b><br><small>${esc(p.sku)} · ${rm(p.price)}</small>`,
        `<span class="${p.stock <= p.min ? "warn" : ""}">${p.stock} unit</span>` +
          (pos
            ? p.stock
              ? btn("Tambah", "add", p.id)
              : "Habis"
            : owner() && !low
              ? btn("Stok masuk", "stock", p.id)
              : ""),
      ),
    )
    .join("");
}
function dashboard() {
  const today = day(Date.now()),
    low = state.products.filter((p) => p.stock <= p.min);
  const active = state.jobs.filter((j) => j.stage < 3);
  const alerts = state.events.filter((e) => e.alert && !e.review);
  const days = Array.from({ length: 7 }, (_, i) =>
    day(Date.now() - (6 - i) * 86400000),
  );
  const amounts = days.map((d) =>
    state.sales.reduce(
      (v, s) => v + (!s.voided && day(s.now) === d ? s.total : 0),
      0,
    ),
  );
  const cards = [
    ["Jualan POS hari ini", rm(amounts[6])],
    ["Servis aktif", active.length],
    ["Stok rendah", low.length],
    ["Baki servis", rm(state.jobs.reduce((v, j) => v + j.total - j.paid, 0))],
  ];
  const chart = `<div class="chart">${days.map((d, i) => `<div title="${rm(amounts[i])}"><meter max="${Math.max(1, ...amounts)}" value="${amounts[i]}"></meter><small>${d.slice(8)}/${d.slice(5, 7)}</small></div>`).join("")}</div>`;
  return (
    `<div class="cards">${cards.map(([k, v]) => `<section><small>${k}</small><strong>${v}</strong></section>`).join("")}</div>` +
    split(
      panel("Jualan POS · 7 hari", chart) +
        panel(
          "Servis akan datang",
          active
            .sort((a, b) => a.date.localeCompare(b.date))
            .slice(0, 5)
            .map((j) => row(esc(j.customer) + " · " + esc(j.work), j.date))
            .join(""),
        ),
      (owner()
        ? panel(
            "Guardian",
            `<p class="warn">${alerts.length} pembatalan menunggu semakan</p>` +
              alerts
                .slice(0, 2)
                .map((e) => row(esc(e.note)))
                .join("") +
              row(btn("Buka Guardian", "page", "Guardian")),
          )
        : "") + panel("Stok rendah", products(false, true)),
    )
  );
}
function pos() {
  let total = 0;
  const lines = cart
    .map(({ id, qty }) => {
      const p = state.products.find((x) => x.id === id);
      total += p.price * qty;
      return row(
        esc(p.name) + "<br>" + rm(qty * p.price),
        btn("−", "minus", id) + qty + btn("+", "add", id),
      );
    })
    .join("");
  return split(
    panel("Pilih produk", products(true)),
    panel(
      "Bakul",
      lines
        ? lines +
            "<strong>" +
            rm(total) +
            "</strong>" +
            form("sale", method, "Rekod bayaran")
        : "<small>Pilih produk untuk bermula.</small>",
    ),
  );
}
function inventory() {
  const list = panel("Senarai produk", products());
  return owner()
    ? split(
        list,
        panel(
          "Produk baharu",
          form(
            "product",
            field("sku", "SKU") +
              field("name", "Nama produk") +
              price("price", "Harga (RM)") +
              field("stock", "Stok awal", "number", 'min="0"') +
              field("min", "Paras amaran", "number", 'min="0" value="3"'),
            "Simpan produk",
          ),
        ),
      )
    : list;
}
function sales() {
  return panel(
    "Rekod jualan",
    state.sales
      .map((s) =>
        row(
          `<b>POS-${s.id} · ${rm(s.total)}</b><br><small>${stamp(s.now)} · ${esc(s.by)} · ${s.method}</small>`,
          (s.voided
            ? '<span class="warn">Dibatalkan</span>'
            : owner()
              ? btn("Batal", "void", s.id)
              : "") + btn("Resit", "sale", s.id),
        ),
      )
      .join(""),
  );
}
function jobs() {
  const list = state.jobs
    .map((j) =>
      panel(
        "S-" + j.id + " · " + esc(j.customer),
        `<p>${esc(j.work)}</p><small>${j.date} · ${esc(j.tech)} · ${stages[j.stage]}</small>${row("Jumlah " + rm(j.total), "Baki " + rm(j.total - j.paid))}${row(btn("Dokumen", "job", j.id), j.stage < 3 ? btn("→ " + stages[j.stage + 1], "advance", j.id) : "")}${j.total > j.paid ? form("payment", price("amount", "Bayaran / deposit (RM)", (j.total - j.paid) / 100) + method, "Rekod bayaran", j.id) : '<b class="good">Selesai dibayar</b>'}`,
      ),
    )
    .join("");
  return split(
    list || panel("Tugasan", ""),
    panel(
      "Sebut harga baharu",
      form(
        "job",
        field("customer", "Pelanggan") +
          field("work", "Kerja") +
          field("tech", "Juruteknik") +
          field("date", "Tarikh", "date") +
          price("total", "Jumlah (RM)"),
        "Simpan sebut harga",
      ),
    ),
  );
}
function guardian() {
  const review = state.events.filter((e) => e.alert && !e.review);
  return (
    panel(
      "Perlu disemak",
      review
        .map((e) => row(esc(e.note), btn("Catat semakan", "review", e.id)))
        .join(""),
    ) +
    panel(
      "Log aktiviti",
      state.events
        .map((e) =>
          row(
            esc(e.note) +
              "<br><small>" +
              esc(e.by) +
              " · " +
              stamp(e.now) +
              "</small>",
            e.review ? "Disemak" : "",
          ),
        )
        .join(""),
    )
  );
}
function ledger() {
  return panel(
    "Penerimaan bersih · semua tarikh",
    "<strong>" +
      rm(state.ledger.reduce((v, l) => v + l.value, 0)) +
      "</strong>" +
      state.ledger
        .map((l) =>
          row(
            l.ref +
              " · " +
              l.method +
              "<br><small>" +
              stamp(l.now) +
              "</small>",
            rm(l.value),
          ),
        )
        .join(""),
  );
}
function doc() {
  const { kind, id } = documentView;
  const sale = kind === "sale",
    x = (sale ? state.sales : state.jobs).find((r) => r.id === id);
  return panel(
    esc(state.name) + (demo ? " · CONTOH" : ""),
    (sale
      ? `<h3>Resit POS-${id} ${x.voided ? "· DIBATALKAN" : ""}</h3>${stamp(x.now)} · ${x.method}${x.lines.map((l) => row(esc(l.name) + " × " + l.qty, rm(l.price * l.qty))).join("")}`
      : `<h3>${x.stage === 0 ? "Sebut harga" : "Penyata servis"} S-${id}</h3>${esc(x.customer)} · ${x.date}${row(esc(x.work))}${row("Dibayar", rm(x.paid))}${row("Baki", rm(x.total - x.paid))}`) +
      row("Jumlah", rm(x.total)) +
      row(btn("Kembali", "back"), btn("Cetak / PDF", "print")),
  );
}
function render() {
  const pages = {
    Ringkasan: dashboard,
    POS: pos,
    Stok: inventory,
    Jualan: sales,
    Servis: jobs,
    ...(owner() ? { Guardian: guardian, Bayaran: ledger } : {}),
  };
  if (!Object.hasOwn(pages, page)) page = "Ringkasan";
  root.innerHTML = `<aside>${brand}<nav>${Object.keys(pages)
    .map((p) => btn(p, "page", p, p === page ? "active" : ""))
    .join(
      "",
    )}</nav><footer><small>${esc(user.name)} · ${owner() ? "Pemilik" : "Staf"}</small>${btn(demo ? "Set semula" : "Log keluar", "logout")}</footer></aside>
  <main>${demo ? '<div class="demo">Demo interaktif · Data contoh sahaja. Perubahan hilang apabila dimuat semula.</div>' : ""}
  <header><div><small>${esc(state.name)}</small><h1>${documentView ? "Dokumen" : page}</h1></div><div>${demo ? "" : btn("Muat semula", "read")} ${btn("+ Jualan", "page", "POS", "primary")}</div></header><div class="stack">${documentView ? doc() : pages[page]()}</div></main>`;
  if (innerWidth <= 760) {
    const nav = root.querySelector("nav");
    nav.scrollLeft = root.querySelector(".active").offsetLeft - 40;
  }
}
root.onsubmit = (e) => {
  e.preventDefault();
  const f = e.target,
    a = { type: f.dataset.type, ...Object.fromEntries(new FormData(f)) };
  if (f.dataset.id) a.id = Number(f.dataset.id);
  for (const k of ["stock", "min"]) if (k in a) a[k] = Number(a[k]);
  for (const k of ["price", "amount", "total"])
    if (k in a) a[k] = Math.round(Number(a[k]) * 100);
  if (a.type === "sale") a.items = cart;
  execute(a);
};
root.onclick = (e) => {
  if (busy) return;
  const { op, id: key } = e.target.dataset,
    id = Number(key);
  if (!op) return;
  if (op === "print") return window.print();
  if (op === "page") {
    page = key;
    documentView = null;
  }
  if (op === "back") documentView = null;
  if (op === "sale" || op === "job") documentView = { kind: op, id };
  if (op === "logout" || op === "read" || op === "advance")
    return execute({ type: op, id });
  if (op === "review" || op === "void") {
    const reason = prompt(
      op === "void" ? "Sebab pembatalan jualan" : "Hasil semakan",
    );
    if (reason) return execute({ type: op, id, reason });
    return;
  }
  if (op === "stock") {
    const qty = prompt("Kuantiti masuk");
    if (qty) return execute({ type: op, id, qty: Number(qty) });
    return;
  }
  if (op === "add" || op === "minus") {
    let line = cart.find((l) => l.id === id);
    if (!line) {
      line = { id, qty: 0 };
      cart.push(line);
    }
    if (
      op === "add" &&
      line.qty >= state.products.find((p) => p.id === id).stock
    )
      return message("Stok tidak mencukupi");
    line.qty += op === "add" ? 1 : -1;
    cart = cart.filter((l) => l.qty > 0);
  }
  render();
};
if (demo) {
  seed();
  render();
} else
  request({ type: "read" })
    .then((d) => {
      state = d.state;
      user = d.user;
      render();
    })
    .catch(login);
