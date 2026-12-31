"use client";
import { useState } from "react";
import { type DocumentProps, useAction } from "./documents";
import { money } from "./ui";
type Entry = {
  source: string;
  entry: number;
  debit: string;
  credit: string;
  memo: string;
  day: string;
  value: number;
};
export type LedgerData = {
  accounts?: string[];
  ledger?: Entry[];
  closing?: { day: string; balance: number };
};
export function Books({
  accounts = [],
  ledger = [],
  closing,
  t,
  busy,
  send,
}: LedgerData & Pick<DocumentProps, "t" | "busy" | "send">) {
  const submit = useAction(send);
  const [account, pick] = useState("");
  const net = (name: string) =>
    ledger.reduce(
      (v, r) =>
        v +
        (r.debit === name ? r.value : 0) -
        (r.credit === name ? r.value : 0),
      0,
    );
  const sum = (names: string[]) => names.reduce((v, n) => v + net(n), 0);
  const revenue = -sum(["Sales", "Service income"]),
    expense = sum(["Cost of sales", "Wages", "Expenses"]);
  const assets = sum([
    "Cash",
    "Card clearing",
    "Bank",
    "QR clearing",
    "Receivables",
    "Inventory",
    "Equipment",
  ]);
  const liabilities = -sum(["Payables", "Deposits"]);
  const options = accounts.map((a) => <option key={a}>{a}</option>);
  const day = (
    <label>
      {t("Tarikh", "Date")}
      <input type="date" required name="day" />
    </label>
  );
  return (
    <div className="stack">
      <div className="notice">
        {t(
          "Draf terkumpul. Masukkan kos jualan, pelarasan inventori dan susut nilai secara manual sebelum semakan.",
          "Cumulative draft. Post cost of sales, inventory adjustments and depreciation manually before review.",
        )}
      </div>
      <div className="columns">
        <section className="stack">
          <h2>{t("Imbangan duga", "Trial balance")}</h2>
          {accounts
            .filter((n) => net(n))
            .map((n) => (
              <div className="line" key={n}>
                <span>{n}</span>
                <b>
                  {net(n) > 0 ? "DR" : "CR"} {money(Math.abs(net(n)))}
                </b>
              </div>
            ))}
          <div className="line">
            {t("Beza", "Difference")}
            <b>{money(sum(accounts))}</b>
          </div>
        </section>
        <section className="stack">
          <h2>{t("Ringkasan kewangan", "Financial summary")}</h2>
          {[
            [t("Hasil", "Income"), revenue],
            [t("Belanja", "Expenses"), expense],
            [t("Untung / rugi", "Profit / loss"), revenue - expense],
            [t("Aset", "Assets"), assets],
            [t("Liabiliti", "Liabilities"), liabilities],
            [
              t(
                "Ekuiti termasuk hasil semasa",
                "Equity including current result",
              ),
              -net("Capital") + revenue - expense,
            ],
            [
              t("Perubahan bank dan tunai", "Cash and bank movement"),
              net("Cash") + net("Bank"),
            ],
          ].map(([name, v]) => (
            <div className="line" key={name}>
              {name}
              <b>{money(Number(v))}</b>
            </div>
          ))}
        </section>
      </div>
      <div className="columns">
        <section>
          <details>
            <summary>{t("Jurnal manual", "Manual journal")}</summary>
            <form
              className="stack"
              onSubmit={async (e) => {
                e.preventDefault();
                const f = e.currentTarget,
                  d = new FormData(f);
                if (
                  await submit("journal", {
                    ...Object.fromEntries(d),
                    value: Math.round(Number(d.get("value")) * 100),
                  })
                )
                  f.reset();
              }}
            >
              {day}
              <label>
                Debit<select name="debit">{options}</select>
              </label>
              <label>
                {t("Kredit", "Credit")}
                <select name="credit">{options}</select>
              </label>
              <label>
                RM
                <input
                  type="number"
                  step=".01"
                  min=".01"
                  required
                  name="value"
                />
              </label>
              <label>
                Memo
                <input name="memo" maxLength={120} required />
              </label>
              <button disabled={busy}>
                {t("Catat jurnal", "Post journal")}
              </button>
            </form>
          </details>
        </section>
        <section className="stack">
          <small>
            {t("Ditutup sehingga", "Closed through")} · {closing?.day || "—"}
          </small>
          <details>
            <summary>
              {t(
                "Padan bank dan tutup tempoh",
                "Reconcile bank and close period",
              )}
            </summary>
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                const d = new FormData(e.currentTarget);
                if (
                  confirm(
                    t(
                      "Kunci tempoh ini secara kekal?",
                      "Permanently lock this period?",
                    ),
                  )
                )
                  void submit("seal", {
                    day: d.get("day"),
                    balance: Math.round(Number(d.get("balance")) * 100),
                  });
              }}
            >
              {day}
              <label>
                {t("Baki penyata bank", "Bank statement balance")} (RM)
                <input type="number" step=".01" required name="balance" />
              </label>
              <button disabled={busy}>
                {t("Sahkan tutup", "Confirm close")}
              </button>
            </form>
          </details>
        </section>
      </div>
      <section className="stack">
        <h2>{t("Lejar am", "General ledger")}</h2>
        <select
          aria-label="Account"
          value={account}
          onChange={(e) => pick(e.target.value)}
        >
          <option value="">{t("Semua akaun", "All accounts")}</option>
          {options}
        </select>
        {ledger
          .filter(
            (e) => !account || e.debit === account || e.credit === account,
          )
          .map((e) => (
            <div className="line" key={e.source + e.entry}>
              <div>
                <b>
                  DR {e.debit} · CR {e.credit}
                </b>
                <p>
                  {e.day} · {e.memo}
                </p>
                <small>{e.source}</small>
              </div>
              {money(e.value)}
            </div>
          ))}
      </section>
    </div>
  );
}
