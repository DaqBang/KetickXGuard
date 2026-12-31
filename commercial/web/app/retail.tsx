"use client";
import { Scan } from "./scan";
import { useRef, useState, type FormEvent } from "react";
import { money, Filter, type T } from "./ui";
type Product = {
  sku: string;
  name: string;
  price: number;
  stock: number;
  minimum: number;
  reserve: number;
};
type Shift = {
  id: string;
  closed: string | null;
  expected: number;
  counted: number;
};
type Receipt = {
  id: string;
  actor: string;
  kind: string;
  lines: (Product & { qty: number; serials?: string[] })[];
  original: string | null;
  reason: string;
  cash: number;
  card: number;
  qr: number;
  createdAt: string;
};
export type RetailData = {
  products?: Product[];
  serials?: { sku: string; location: string; serial: string }[];
  purchases?: {
    id: string;
    sku: string;
    units: number;
    received: number;
    cost: number;
    supplier: string;
  }[];
  shifts?: Shift[];
  receipts?: Receipt[];
};
export type Props = {
  data: RetailData & { role: string; company?: string };
  busy: boolean;
  send: (type: string, fields: Record<string, unknown>) => Promise<boolean>;
  t: T;
};
function sen(v: FormDataEntryValue | null) {
  return Math.round(Number(v) * 100);
}
export function Retail({ data, busy, send, t }: Props) {
  const [roll, width] = useState("80");
  const owner = data.role === "OWNER",
    products = data.products || [],
    receipts = data.receipts || [];
  const shift = data.shifts?.find((s) => !s.closed),
    last = data.shifts?.find((s) => s.closed);
  const [q, search] = useState(""),
    [cart, set] = useState<{ sku: string; price: number; qty: number }[]>([]),
    [print, show] = useState<Receipt>();
  const pending = useRef({ body: "", key: "" });
  async function submit(type: string, payload: Record<string, unknown>) {
    const body = JSON.stringify([type, payload, shift?.id]);
    if (pending.current.body !== body)
      pending.current = { body, key: crypto.randomUUID() };
    if (
      await send(type, {
        ...payload,
        shiftId: shift?.id,
        key: pending.current.key,
      })
    ) {
      pending.current = { body: "", key: "" };
      if (type === "sale") set([]);
      return true;
    }
    return false;
  }
  function form(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    return new FormData(e.currentTarget);
  }
  const total = cart.reduce((v, l) => v + l.qty * l.price, 0);
  function add(p: Product, by = 1) {
    const qty = (cart.find((l) => l.sku === p.sku)?.qty || 0) + by;
    if (by > 0 && qty > p.stock) return;
    set([
      ...cart.filter((l) => l.sku !== p.sku),
      ...(qty > 0 ? [{ sku: p.sku, price: p.price, qty }] : []),
    ]);
  }
  const amount = (name: string, label: string, value = 0) => (
    <label>
      {label} (RM)
      <input
        type="number"
        required
        name={name}
        min="0"
        step=".01"
        max="10000000"
        defaultValue={(value / 100).toFixed(2)}
      />
    </label>
  );
  const bill = (r: Receipt) => money(r.cash + r.card + r.qr);
  if (print)
    return (
      <section className={"stack receipt paper" + roll}>
        <select
          aria-label="Paper"
          value={roll}
          onChange={(e) => width(e.target.value)}
        >
          <option value="58">58 mm</option>
          <option value="80">80 mm</option>
          <option value="A4">A4</option>
        </select>
        <h2>{data.company}</h2>
        <b>
          {print.kind.toUpperCase()} · {print.id}
        </b>
        <small>
          {new Date(print.createdAt).toLocaleString("en-MY", {
            timeZone: "Asia/Kuala_Lumpur",
          })}{" "}
          · {print.actor}
        </small>
        {print.original && (
          <p>
            {print.original} · {print.reason}
          </p>
        )}
        {print.lines.map((l) => (
          <div className="line" key={l.sku}>
            {l.name} × {l.qty} {l.serials?.join(", ")}
            <span>{money(l.qty * l.price)}</span>
          </div>
        ))}
        <div className="line">
          {t("Jumlah", "Total")}
          <b>{bill(print)}</b>
        </div>
        <p>
          {t("Tunai", "Cash")} {money(print.cash)} · {t("Kad", "Card")}{" "}
          {money(print.card)} · QR {money(print.qr)}
        </p>
        <button onClick={() => window.print()}>
          {t("Cetak resit", "Print receipt")}
        </button>
        <button onClick={() => show(undefined)}>{t("Kembali", "Back")}</button>
      </section>
    );
  return (
    <div className="columns">
      <div className="stack">
        <section className="stack">
          <h2>{t("Katalog", "Catalog")}</h2>
          <Filter t={t} value={q} change={search} />
          <Scan
            t={t}
            select={(sku) => {
              const p = products.find((x) => x.sku === sku);
              if (
                !p ||
                !shift ||
                busy ||
                p.stock <= (cart.find((l) => l.sku === sku)?.qty || 0)
              )
                return false;
              add(p);
              return true;
            }}
          />
          {products
            .filter((p) =>
              (p.sku + " " + p.name).toLowerCase().includes(q.toLowerCase()),
            )
            .map((p) => (
              <div className="line" key={p.sku}>
                <div>
                  <b>{p.name}</b>
                  <p>
                    {p.sku} · {money(p.price)} · {p.stock}{" "}
                    {p.stock <= p.minimum ? t("stok rendah", "low stock") : ""}
                  </p>
                </div>
                <button
                  disabled={busy || !shift || !p.stock}
                  onClick={() => add(p)}
                >
                  {t("Tambah", "Add")}
                </button>
              </div>
            ))}
          {!products.length && (
            <small>{t("Belum ada produk.", "No products yet.")}</small>
          )}
        </section>
        {owner && (
          <section>
            <details>
              <summary>{t("Daftar produk", "Create product")}</summary>
              <form
                className="stack"
                onSubmit={async (e) => {
                  const f = e.currentTarget,
                    d = form(e);
                  if (
                    await submit("product", {
                      sku: d.get("sku"),
                      name: d.get("name"),
                      price: sen(d.get("price")),
                      stock: Number(d.get("stock")),
                      minimum: Number(d.get("minimum")),
                    })
                  )
                    f.reset();
                }}
              >
                <label>
                  SKU
                  <input name="sku" required maxLength={120} />
                </label>
                <label>
                  {t("Nama produk", "Product")}
                  <input required name="name" maxLength={120} />
                </label>
                {amount("price", t("Harga", "Price"))}
                <label>
                  {t("Stok awal", "Opening stock")}
                  <input name="stock" type="number" min="0" required />
                </label>
                <label>
                  {t("Paras amaran", "Low threshold")}
                  <input
                    name="minimum"
                    type="number"
                    min="0"
                    defaultValue="3"
                    required
                  />
                </label>
                <button disabled={busy}>
                  {t("Simpan produk", "Save product")}
                </button>
              </form>
            </details>
          </section>
        )}
        <section className="stack">
          <h2>{t("Resit terkini", "Recent receipts")}</h2>
          {receipts.map((r) => (
            <div key={r.id} className="line">
              <div>
                <small>
                  {r.kind.toUpperCase()} · {r.id.slice(0, 8)} · {r.actor}
                </small>
                <p>{bill(r)}</p>
              </div>
              <button onClick={() => show(r)}>{t("Resit", "Receipt")}</button>
              {shift &&
                owner &&
                r.kind === "sale" &&
                !receipts.some((x) => x.original === r.id) &&
                ["void", "refund"].map((kind) => (
                  <button
                    key={kind}
                    disabled={busy}
                    onClick={() => {
                      const reason = prompt(
                        t("Sebab pembalikan penuh", "Reason for full reversal"),
                      );
                      if (reason) void submit(kind, { original: r.id, reason });
                    }}
                  >
                    {kind === "void"
                      ? t("Batal", "Void")
                      : t("Pulangan", "Refund")}
                  </button>
                ))}
            </div>
          ))}
        </section>
      </div>
      <div className="stack">
        <section className="stack">
          <h2>{t("Syif kaunter", "Cashier shift")}</h2>
          {shift ? (
            <>
              <p>
                {t("Tunai dijangka", "Expected cash")} · {money(shift.expected)}
              </p>
              <details>
                <summary>{t("Tutup syif", "Close shift")}</summary>
                <form
                  className="stack"
                  onSubmit={(e) => {
                    const d = form(e);
                    void submit("close", { counted: sen(d.get("counted")) });
                  }}
                >
                  {amount("counted", t("Tunai dikira", "Counted cash"))}
                  <button disabled={busy || !!cart.length}>
                    {t("Sahkan tutup", "Confirm close")}
                  </button>
                </form>
              </details>
            </>
          ) : (
            <form
              className="stack"
              onSubmit={(e) => {
                const d = form(e);
                void submit("open", { opening: sen(d.get("opening")) });
              }}
            >
              {amount("opening", t("Tunai pembukaan", "Opening cash"))}
              <button className="primary" disabled={busy}>
                {t("Buka syif", "Open shift")}
              </button>
            </form>
          )}
          {last && (
            <small>
              {t("Beza syif lalu", "Previous variance")} ·{" "}
              {money(last.counted - last.expected)}
            </small>
          )}
        </section>
        {shift && (
          <section className="stack">
            <h2>{t("Bakul", "Cart")}</h2>
            {cart.map((l) => (
              <div className="line" key={l.sku}>
                {l.sku} × {l.qty}
                <button
                  onClick={() =>
                    add(
                      products.find((p) => p.sku === l.sku)!,
                      -1,
                    )
                  }
                >
                  −
                </button>
              </div>
            ))}
            <b>{money(total)}</b>
            {cart.length > 0 && (
              <form
                key={total}
                className="stack"
                onSubmit={(e) => {
                  const d = form(e);
                  void submit("sale", {
                    items: cart.map((l, i) => ({
                      ...l,
                      serials: d.getAll("serial" + i),
                    })),
                    cash: sen(d.get("cash")),
                    card: sen(d.get("card")),
                    qr: sen(d.get("qr")),
                  });
                }}
              >
                {cart.map((l, i) => {
                  const available =
                    data.serials?.filter(
                      (s) => s.location === "POS" && s.sku === l.sku,
                    ) || [];
                  return available.length ? (
                    <fieldset key={l.sku}>
                      <legend>
                        {l.sku} ·{" "}
                        {t("Pilih nombor siri", "Select serial numbers")}
                      </legend>
                      {available.map((s) => (
                        <label key={s.serial} className="flex! items-center">
                          <input
                            type="checkbox"
                            name={"serial" + i}
                            value={s.serial}
                          />
                          {s.serial}
                        </label>
                      ))}
                    </fieldset>
                  ) : null;
                })}
                {amount("cash", t("Tunai", "Cash"), total)}
                {amount("card", t("Kad", "Card"))}
                {amount("qr", "QR")}
                <small>
                  {t(
                    "Rekod bayaran yang sudah diterima sahaja.",
                    "Record payments already received.",
                  )}
                </small>
                <button className="primary" disabled={busy}>
                  {t("Rekod jualan", "Record sale")}
                </button>
              </form>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
