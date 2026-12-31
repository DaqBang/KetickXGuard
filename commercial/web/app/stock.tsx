"use client";
import type { Props } from "./retail";
import { Filter, money } from "./ui";
import { useState, useRef, type ReactNode } from "react";
export function Stock({ data, t, send, busy }: Props) {
  const [q, search] = useState("");
  const pending = useRef({ body: "", key: "" });
  const sku = (
    <label>
      SKU
      <select name="sku" required>
        {data.products?.map((p) => (
          <option key={p.sku} value={p.sku}>
            {p.sku} · {p.name}
          </option>
        ))}
      </select>
    </label>
  );
  const serials = (
    <label>
      {t(
        "Nombor siri dipisahkan koma (jika ada)",
        "Comma-separated serials, if tracked",
      )}
      <input name="serials" />
    </label>
  );
  function form(
    type: string,
    title: string,
    extra: ReactNode,
    context: Record<string, unknown> = {},
  ) {
    return (
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = e.currentTarget,
            d = new FormData(f);
          const payload = {
            ...Object.fromEntries(d),
            ...context,
            qty: Number(d.get("qty")),
            cost: Math.round(Number(d.get("cost")) * 100),
            serials: String(d.get("serials") || "")
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean),
          };
          const body = JSON.stringify([type, payload]);
          if (body !== pending.current.body)
            pending.current = { body, key: crypto.randomUUID() };
          if (await send(type, { ...payload, key: pending.current.key })) {
            f.reset();
            pending.current = { body: "", key: "" };
          }
        }}
      >
        {extra}
        <label>
          {t("Kuantiti", "Quantity")}
          <input
            required
            name="qty"
            min={type === "count" ? 0 : 1}
            type="number"
            max="1000000"
          />
        </label>
        <button disabled={busy} className="primary">
          {title}
        </button>
      </form>
    );
  }
  return (
    <div className="columns">
      <div className="stack">
        <section className="stack">
          <h2>{t("Baki mengikut lokasi", "Stock by location")}</h2>
          {Filter({ t, value: q, change: search })}
          {!data.products?.length && (
            <p>
              {t(
                "Daftar produk di POS dahulu.",
                "Create a product in POS first.",
              )}
            </p>
          )}
          {data.products
            ?.filter((p) =>
              (p.sku + p.name).toLowerCase().includes(q.toLowerCase()),
            )
            .map((p) => (
              <div key={p.sku} className="stack">
                <div className="line">
                  <b>
                    {p.sku} · {p.name}
                  </b>
                  <span>
                    POS {p.stock} · {t("Stor", "Store")} {p.reserve}
                  </span>
                </div>
                <small>
                  {data.serials
                    ?.filter((s) => s.sku === p.sku)
                    .map((s) => s.serial + " (" + s.location + ")")
                    .join(" · ")}
                </small>
                <details>
                  <summary>
                    {t("Kiraan fizikal kaunter", "Counter stocktake")}
                  </summary>
                  {form(
                    "count",
                    t("Sahkan kiraan", "Confirm count"),
                    <label>
                      {t("Sebab pelarasan", "Reason")}
                      <input name="reason" required />
                    </label>,
                    { sku: p.sku, expected: p.stock },
                  )}
                </details>
              </div>
            ))}
        </section>
        <section className="stack">
          <h2>{t("Pesanan belian", "Purchase orders")}</h2>
          {data.purchases?.map((p) => (
            <div key={p.id} className="stack">
              <div className="line">
                <b>
                  {p.sku} · {p.supplier}
                </b>{" "}
                {p.received} / {p.units}
              </div>
              <small>
                PO-{p.id.slice(0, 8)} · {money(p.cost * p.units)}
              </small>
              {p.units > p.received ? (
                <details>
                  <summary>{t("Terima stok", "Receive goods")}</summary>
                  {form(
                    "receive",
                    t("Terima ke stor", "Receive into store"),
                    serials,
                    { sku: p.sku, purchaseId: p.id },
                  )}
                </details>
              ) : (
                <span className="chip">{t("Diterima", "Received")}</span>
              )}
            </div>
          ))}
        </section>
      </div>
      <div className="stack">
        <section className="stack">
          <h2>{t("Pesanan baharu", "New order")}</h2>
          {form(
            "order",
            t("Simpan pesanan", "Save order"),
            <>
              {sku}
              <label>
                {t("Pembekal", "Supplier")}
                <input name="supplier" required />
              </label>
              <label>
                {t("Kos seunit", "Unit cost")} (RM)
                <input
                  name="cost"
                  type="number"
                  required
                  min=".01"
                  step=".01"
                />
              </label>
            </>,
          )}
        </section>
        <section className="stack">
          <h2>{t("Pindahan", "Transfer")}</h2>
          {form(
            "transfer",
            t("Pindah stok", "Move stock"),
            <>
              {sku}
              <label>
                {t("Arah", "Direction")}
                <select name="from">
                  <option value="STORE">{t("Stor", "Store")} → POS</option>
                  <option value="POS">POS → {t("Stor", "Store")}</option>
                </select>
              </label>
              {serials}
            </>,
          )}
        </section>
      </div>
    </div>
  );
}
