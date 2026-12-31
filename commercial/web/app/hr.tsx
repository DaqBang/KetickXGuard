"use client";
import { useState } from "react";
import type { DocumentProps } from "./documents";
import { money } from "./ui";
type Slip = {
  employee: string;
  month: string;
  gross: number;
  deductions: number;
  note: string;
};
export type Personnel = {
  attendance?: { employee: string; id: string; start: string; end?: string }[];
  payroll?: Slip[];
  leave?: {
    id: string;
    employee: string;
    start: string;
    end: string;
    reason: string;
    decision?: string;
  }[];
};
const stamp = (s: string) =>
  new Date(s).toLocaleString("en-MY", { timeZone: "Asia/Kuala_Lumpur" });
export function HR({
  data,
  t,
  busy,
  send,
}: {
  data: Personnel & {
    company?: string;
    login: string;
    users?: { login: string }[];
  };
} & Pick<DocumentProps, "t" | "busy" | "send">) {
  const [slip, select] = useState<Slip>();
  const active = data.attendance?.some(
    (a) => a.employee === data.login && !a.end,
  );
  if (slip)
    return (
      <section className="stack receipt">
        <h2>
          {data.company} · {t("Slip gaji", "Payslip")}
        </h2>
        <b>
          {slip.employee} · {slip.month}
        </b>
        <div className="line">
          {t("Kasar", "Gross")}
          {money(slip.gross)}
        </div>
        <div className="line">
          {t("Potongan", "Deductions")}
          {money(slip.deductions)}
        </div>
        <p>{slip.note}</p>
        <div className="line">
          {t("Bersih", "Net")}
          <b>{money(slip.gross - slip.deductions)}</b>
        </div>
        <button onClick={() => window.print()}>{t("Cetak", "Print")}</button>
        <button onClick={() => select(undefined)}>
          {t("Kembali", "Back")}
        </button>
      </section>
    );
  return (
    <div className="columns">
      <div className="stack">
        <section className="stack">
          <h2>{t("Kehadiran", "Attendance")}</h2>
          <button
            disabled={busy}
            onClick={() => send(active ? "clockOut" : "clockIn", {})}
          >
            {active
              ? t("Daftar keluar", "Clock out")
              : t("Daftar masuk", "Clock in")}
          </button>
          {data.attendance?.slice(0, 30).map((a) => (
            <div className="line" key={a.id}>
              {a.employee}
              <small>
                {stamp(a.start)} – {a.end ? stamp(a.end) : "…"}
              </small>
            </div>
          ))}
        </section>
        <section className="stack">
          <h2>{t("Cuti", "Leave")}</h2>
          <form
            className="stack"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = e.currentTarget;
              if (await send("leave", Object.fromEntries(new FormData(f))))
                f.reset();
            }}
          >
            <label>
              {t("Mula", "From")}
              <input name="start" type="date" required />
            </label>
            <label>
              {t("Akhir", "Until")}
              <input name="end" type="date" required />
            </label>
            <label>
              {t("Sebab", "Reason")}
              <input name="reason" maxLength={120} required />
            </label>
            <button disabled={busy}>{t("Mohon cuti", "Request leave")}</button>
          </form>
          {data.leave?.map((l) => (
            <div key={l.id} className="line">
              {l.employee} · {l.start} – {l.end} · {l.reason}
              {l.decision ||
                (data.users
                  ? ["APPROVED", "DECLINED"].map((decision) => (
                      <button
                        disabled={busy}
                        key={decision}
                        onClick={() => send("decide", { decision, id: l.id })}
                      >
                        {decision}
                      </button>
                    ))
                  : "…")}
            </div>
          ))}
        </section>
      </div>
      <section className="stack">
        <h2>{t("Slip gaji", "Payslips")}</h2>
        {data.users && (
          <form
            className="stack"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = e.currentTarget,
                d = new FormData(f);
              if (
                confirm(
                  t(
                    "Sahkan satu slip bagi bulan ini?",
                    "Confirm one payslip for this month?",
                  ),
                ) &&
                (await send("payroll", {
                  ...Object.fromEntries(d),
                  gross: Math.round(Number(d.get("gross")) * 100),
                  deductions: Math.round(Number(d.get("deductions")) * 100),
                }))
              )
                f.reset();
            }}
          >
            <small>
              {t(
                "Potongan manual. Tiada pengiraan caruman atau cukai automatik.",
                "Manual deductions. No automatic contribution or tax calculations.",
              )}
            </small>
            <label>
              {t("Staf", "Employee")}
              <select name="employee">
                {data.users.map((u) => (
                  <option key={u.login}>{u.login}</option>
                ))}
              </select>
            </label>
            <label>
              {t("Bulan", "Month")}
              <input name="month" type="month" required />
            </label>
            <label>
              {t("Gaji kasar", "Gross pay")} (RM)
              <input required type="number" name="gross" min=".01" step=".01" />
            </label>
            <label>
              {t("Potongan", "Deductions")} (RM)
              <input
                required
                type="number"
                name="deductions"
                min="0"
                step=".01"
              />
            </label>
            <label>
              {t("Butiran potongan", "Deduction details")}
              <input required maxLength={120} name="note" />
            </label>
            <button className="primary" disabled={busy}>
              {t("Terbitkan slip", "Issue payslip")}
            </button>
          </form>
        )}
        {data.payroll?.map((s) => (
          <button key={s.employee + s.month} onClick={() => select(s)}>
            {s.employee} · {s.month} · {money(s.gross - s.deductions)}
          </button>
        ))}
      </section>
    </div>
  );
}
