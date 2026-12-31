function check(ok, message = "Maklumat tidak sah") {
  if (!ok) throw new Error(message);
}
function clean(v) {
  check(
    typeof v === "string" && v.trim().length > 0 && v.length <= 120,
    "Isikan teks antara 1 hingga 120 aksara",
  );
  return v.trim();
}
function integer(n, min = 1, max = 99999999) {
  check(
    Number.isSafeInteger(n) && n >= min && n <= max,
    "Semak nilai atau kuantiti",
  );
  return n;
}
const findRow = (rows, id) => {
  const row = rows.find((x) => x.id === id);
  check(row, "Rekod tidak ditemui");
  return row;
};
function fresh(name) {
  return {
    name: clean(name),
    products: [],
    sales: [],
    jobs: [],
    events: [],
    ledger: [],
    version: 0,
  };
}
const stages = ["Sebut harga", "Dijadualkan", "Dalam kerja", "Siap"];
function apply(s, a, user, now = Date.now()) {
  const owner = user.role === "owner";
  check(
    owner || ["sale", "job", "advance", "payment"].includes(a.type),
    "Akses pemilik diperlukan",
  );
  const id = s.version + 1;
  let note = "",
    alert = false;
  function post(value, ref, method) {
    check(["Tunai", "Kad", "QR", "Bank"].includes(method));
    s.ledger.unshift({ id, value, ref, method, now });
  }
  switch (a.type) {
    case "product": {
      const sku = clean(a.sku).toUpperCase(),
        name = clean(a.name);
      check(!s.products.some((p) => p.sku === sku), "SKU telah digunakan");
      s.products.push({
        sku,
        name,
        id,
        stock: integer(a.stock, 0, 1000000),
        price: integer(a.price),
        min: integer(a.min, 0, 1000000),
      });
      note = "Produk baharu · " + sku;
      break;
    }
    case "stock": {
      const p = findRow(s.products, a.id);
      p.stock = integer(p.stock + integer(a.qty, 1, 1000000), 0, 1000000);
      note = "Stok masuk · " + p.sku + " × " + a.qty;
      break;
    }
    case "sale": {
      check(
        Array.isArray(a.items) && a.items.length > 0 && a.items.length <= 100,
        "Semak bakul",
      );
      const seen = new Set();
      const lines = a.items.map((item) => {
        const p = findRow(s.products, item.id),
          qty = integer(item.qty, 1, 1000000);
        check(
          !seen.has(p.id) && qty <= p.stock,
          "Stok tidak cukup atau SKU berulang",
        );
        seen.add(p.id);
        p.stock -= qty;
        return { id: p.id, name: p.name, price: p.price, qty };
      });
      const total = integer(
        lines.reduce((sum, l) => sum + l.price * l.qty, 0),
        1,
        9999999999,
      );
      post(total, "POS-" + id, a.method);
      s.sales.unshift({
        id,
        lines,
        total,
        now,
        method: a.method,
        by: user.name,
      });
      note = "Jualan POS-" + id;
      break;
    }
    case "void": {
      const sale = findRow(s.sales, a.id);
      check(!sale.voided, "Sudah dibatalkan");
      sale.voided = now;
      sale.reason = clean(a.reason);
      for (const line of sale.lines)
        findRow(s.products, line.id).stock += line.qty;
      post(-sale.total, "Batal POS-" + sale.id, sale.method);
      const count = s.sales.filter(
        (x) => x.voided && x.voided >= now - 1800000,
      ).length;
      note =
        "Batal POS-" +
        sale.id +
        " · " +
        sale.reason +
        " · " +
        count +
        " pembatalan dalam 30 minit";
      alert = true;
      break;
    }
    case "job": {
      check(
        /^\d{4}-\d\d-\d\d$/.test(a.date) && Number.isFinite(Date.parse(a.date)),
      );
      const job = {
        id,
        customer: clean(a.customer),
        work: clean(a.work),
        tech: clean(a.tech),
        date: a.date,
        total: integer(a.total),
        paid: 0,
        stage: 0,
      };
      s.jobs.unshift(job);
      note = "Sebut harga S-" + id;
      break;
    }
    case "advance": {
      const j = findRow(s.jobs, a.id);
      check(j.stage < 3);
      note = "S-" + j.id + " · " + stages[++j.stage];
      break;
    }
    case "payment": {
      const j = findRow(s.jobs, a.id);
      const paid = integer(a.amount);
      check(paid <= j.total - j.paid, "Bayaran melebihi baki");
      j.paid += paid;
      post(paid, "S-" + j.id, a.method);
      note = "Bayaran servis S-" + j.id;
      break;
    }
    case "review": {
      const e = findRow(s.events, a.id);
      check(e.alert && !e.review);
      e.review = clean(a.reason);
      note = "Semakan #" + e.id + " · " + e.review;
      break;
    }
    default:
      throw new Error("Tindakan tidak dikenali");
  }
  s.events.unshift({ id, now, note, by: user.name, alert });
  s.version = id;
  return s;
}
export { apply, fresh, clean, check, stages };
