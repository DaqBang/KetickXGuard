"use client";
import { money } from "./ui";
import type { Job } from "./jobs";
import type { Alert } from "./guardian";
import type { DocumentProps } from "./documents";
import type { RetailData } from "./retail";
export type Day = { day: string; net: number; count: number };
export function Overview({
  days,
  jobs,
  products,
  documents,
  alerts,
  send,
  t,
  busy,
  go,
}: RetailData &
  DocumentProps & {
    days: Day[];
    jobs: Job[];
    alerts: Alert[];
    go: (tab: string) => void;
  }) {
  const today = days[6],
    peak = Math.max(1, ...days.map((d) => Math.abs(d.net))),
    pending = jobs.filter((j) => j.stage === 2 && !j.approvedAt);
  const outstanding = documents.reduce(
    (v, d) => v + (d.invoiced ? d.amount - d.paid : 0),
    0,
  );
  const low = products?.filter((p) => p.stock <= p.minimum) || [];
  const follow = new Set(
    documents
      .filter((d) => d.client.followUp && d.client.followUp <= today.day)
      .map((d) => d.client.id),
  );
  const open = alerts.filter((a) => !a.result);
  const cards = [
    [t("POS bersih hari ini", "Net POS today"), money(today.net), "pos"],
    [t("Baki invois", "Invoices due"), money(outstanding), "docs"],
    [
      t("Servis aktif", "Active jobs"),
      jobs.filter((j) => j.stage < 2).length,
      "jobs",
    ],
    [t("Stok kaunter rendah", "Low counter stock"), low.length, "stock"],
  ] as const;
  return (
    <div className="stack">
      <div className="metrics">
        {cards.map(([name, value, target]) => (
          <button key={target} onClick={() => go(target)}>
            <small>{name}</small>
            <strong>{value}</strong>
          </button>
        ))}
      </div>
      <div className="columns">
        <section className="stack">
          <h2>{t("Jualan POS bersih · 7 hari", "Net POS sales · 7 days")}</h2>
          {days.map((d) => (
            <div className="trend" key={d.day}>
              <small>{d.day.slice(5)}</small>
              <div>
                <i
                  style={{
                    width: (Math.abs(d.net) * 100) / peak + "%",
                    background: d.net < 0 ? "#bb653a" : "var(--green)",
                  }}
                />
              </div>
              <b>{money(d.net)}</b>
            </div>
          ))}
          <small>
            {t(
              "Mengikut tarikh transaksi di Malaysia, termasuk pembatalan dan pulangan.",
              "Malaysia transaction dates, including voids and refunds.",
            )}
          </small>
        </section>
        <section className="stack">
          <h2>{t("Untuk tindakan", "Action items")}</h2>
          <button onClick={() => go("guard")}>Guardian · {open.length}</button>
          <button onClick={() => go("crm")}>
            {t("Susulan pelanggan", "Customer follow-ups")} · {follow.size}
          </button>
          <h2>
            {t("Kelulusan kerja", "Job approvals")} · {pending.length}
          </h2>
          {pending.map((j) => (
            <div key={j.id} className="stack">
              <b>
                {j.document.client.name} · {j.technician}
              </b>
              <p>
                {j.document.description} · {money(j.cost)}
              </p>
              <small>{j.evidence}</small>
              <button
                disabled={busy}
                onClick={() => send("approve", { id: j.id })}
              >
                {t("Luluskan kerja", "Approve job")}
              </button>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
