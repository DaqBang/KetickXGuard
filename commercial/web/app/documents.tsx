"use client";
import { useState, useRef, type FormEvent } from "react";
import { Filter, money, type T } from "./ui";
export type Doc = {
  id: string;
  number: number;
  amount: number;
  paid: number;
  description: string;
  invoiced?: string;
  createdAt: string;
  client: { id: string; name: string; contact: string; followUp?: string };
  payments: {
    id: string;
    amount: number;
    method: string;
    createdAt: string;
    original?: string;
  }[];
};
export type DocumentProps = {
  documents: Doc[];
  busy: boolean;
  company?: string;
  send: (type: string, fields: Record<string, unknown>) => Promise<boolean>;
  t: T;
};
export function useAction(send: DocumentProps["send"]) {
  const pending = useRef({ body: "", key: "" });
  return async (type: string, payload: Record<string, unknown>) => {
    const body = JSON.stringify([type, payload]);
    if (pending.current.body !== body)
      pending.current = { body, key: crypto.randomUUID() };
    if (!(await send(type, { ...payload, key: pending.current.key })))
      return false;
    pending.current = { body: "", key: "" };
    return true;
  };
}
export function Documents({
  documents,
  t,
  company,
  busy,
  send,
}: DocumentProps) {
  const [query, search] = useState(""),
    [print, show] = useState("");
  const submit = useAction(send);
  async function save(
    e: FormEvent<HTMLFormElement>,
    type: string,
    documentId?: string,
  ) {
    e.preventDefault();
    const f = e.currentTarget,
      d = new FormData(f);
    if (
      await submit(type, {
        ...Object.fromEntries(d),
        documentId,
        amount: Math.round(Number(d.get("amount")) * 100),
      })
    )
      f.reset();
  }
  const value = (max = 10000000) => (
    <label>
      {t("Jumlah", "Amount")} (RM)
      <input
        name="amount"
        type="number"
        step=".01"
        required
        min=".01"
        max={max}
      />
    </label>
  );
  const label = (d: Doc) =>
    (d.invoiced ? "INV-" : "QUO-") + String(d.number).padStart(6, "0");
  const detail = (d: Doc) => (
    <>
      <h2>
        {label(d)} · {d.client.name}
      </h2>
      <small>
        {d.client.contact} ·{" "}
        {new Date(d.invoiced || d.createdAt).toLocaleDateString("en-MY", {
          timeZone: "Asia/Kuala_Lumpur",
        })}
      </small>
      <p>{d.description}</p>
      <div className="line">
        {t("Jumlah", "Total")}
        <b>{money(d.amount)}</b>
      </div>
      {d.payments.map((p) => (
        <div className="line" key={p.id}>
          <small>
            {p.method} · {p.id.slice(0, 8)} ·{" "}
            {new Date(p.createdAt).toLocaleDateString("en-MY", {
              timeZone: "Asia/Kuala_Lumpur",
            })}
          </small>
          {money(p.amount)}
          {!print &&
            p.amount > 0 &&
            !d.payments.some((x) => x.original === p.id) && (
              <button
                disabled={busy}
                onClick={() => {
                  const reason = prompt(
                    t("Sebab pembalikan", "Reversal reason"),
                  );
                  if (reason)
                    void submit("credit", {
                      documentId: d.id,
                      original: p.id,
                      reason,
                    });
                }}
              >
                {t("Balikkan", "Reverse")}
              </button>
            )}
        </div>
      ))}
      <div className="line">
        {t("Baki", "Balance")}
        <b>{money(d.amount - d.paid)}</b>
      </div>
    </>
  );
  const selected = documents.find((d) => d.id === print);
  if (selected)
    return (
      <section className="receipt stack">
        <h1>{company}</h1>
        {detail(selected)}
        <button onClick={() => window.print()}>
          {t("Cetak / PDF", "Print / PDF")}
        </button>
        <button onClick={() => show("")}>{t("Kembali", "Back")}</button>
      </section>
    );
  return (
    <div className="columns">
      <div className="stack">
        <Filter t={t} value={query} change={search} />
        {documents
          .filter((d) =>
            (label(d) + d.client.name + d.client.contact)
              .toLowerCase()
              .includes(query.toLowerCase()),
          )
          .map((d) => (
            <section className="stack" key={d.id}>
              {detail(d)}
              <div className="line">
                <button onClick={() => show(d.id)}>
                  {t("Cetak", "Print")}
                </button>
                {!d.invoiced && (
                  <button
                    disabled={busy}
                    onClick={() => submit("invoice", { documentId: d.id })}
                  >
                    {t("Jadikan invois", "Convert to invoice")}
                  </button>
                )}
              </div>
              {d.amount > d.paid && (
                <form
                  className="stack"
                  onSubmit={(e) => save(e, "payment", d.id)}
                >
                  {value((d.amount - d.paid) / 100)}
                  <label>
                    {t("Kaedah", "Method")}
                    <select name="method">
                      {["BANK", "CARD", "QR", "CASH"].map((m) => (
                        <option key={m}>{m}</option>
                      ))}
                    </select>
                  </label>
                  <small>
                    {t(
                      "Bayaran dokumen berasingan daripada tunai syif POS.",
                      "Document payments are separate from POS cash shifts.",
                    )}
                  </small>
                  <button disabled={busy}>
                    {t("Rekod bayaran", "Record payment")}
                  </button>
                </form>
              )}
            </section>
          ))}
      </div>
      <section className="stack">
        <h2>{t("Sebut harga baharu", "New quote")}</h2>
        <form className="stack" onSubmit={(e) => save(e, "quote")}>
          <label>
            {t("Pelanggan", "Customer")}
            <input name="name" required maxLength={120} />
          </label>
          <label>
            {t("Telefon atau e-mel", "Phone or email")}
            <input name="contact" required maxLength={120} />
          </label>
          <label>
            {t("Butiran", "Description")}
            <input name="description" required maxLength={120} />
          </label>
          {value()}
          <button disabled={busy} className="primary">
            {t("Buat sebut harga", "Create quote")}
          </button>
        </form>
      </section>
    </div>
  );
}
