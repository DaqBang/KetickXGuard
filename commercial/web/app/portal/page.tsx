"use client";
import { useEffect, useState } from "react";
import { brand, money, useDisplay } from "../ui";
type Portal = {
  company: string;
  customer: string;
  documents: {
    invoiced: string | null;
    number: number;
    description: string;
    amount: number;
    paid: number;
  }[];
};
export default function Page() {
  const [portal, show] = useState<Portal>(),
    [error, fail] = useState(false);
  const { controls, t } = useDisplay();
  useEffect(() => {
    const token = location.hash.slice(1);
    fetch("/api/workspace", {
      method: "POST",
      credentials: "omit",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "portal", token }),
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        show(await r.json());
        history.replaceState(null, "", location.pathname);
      })
      .catch(() => fail(true));
  }, []);
  return (
    <main className="stack">
      <header>
        {brand}
        {controls}
      </header>
      {portal ? (
        <>
          <h1>{portal.company}</h1>
          <h2>{portal.customer}</h2>
          {portal.documents.map((d) => (
            <section className="stack" key={d.number}>
              <h2>
                {d.invoiced ? "INV-" : "QUO-"}
                {String(d.number).padStart(6, "0")}
              </h2>
              <p>{d.description}</p>
              <div className="line">
                {t("Jumlah", "Total")}
                <b>{money(d.amount)}</b>
              </div>
              <div className="line">
                {t("Bayaran", "Paid")}
                <b>{money(d.paid)}</b>
              </div>
              <div className="line">
                {t("Baki", "Balance")}
                <b>{money(d.amount - d.paid)}</b>
              </div>
            </section>
          ))}
        </>
      ) : error ? (
        t("Pautan tidak sah atau tamat tempoh.", "Invalid or expired link.")
      ) : (
        t("Memuatkan…", "Loading…")
      )}
    </main>
  );
}
