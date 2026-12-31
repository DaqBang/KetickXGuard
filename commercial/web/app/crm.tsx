"use client";
import { useState } from "react";
import type { DocumentProps } from "./documents";
import { Filter, money } from "./ui";
export function CRM({
  t,
  documents,
  send,
  busy,
  shared,
  link,
}: DocumentProps & { shared?: string; link?: string }) {
  const [q, search] = useState("");
  const clients = Array.from(
    new Map(documents.map((d) => [d.client.id, d.client])).values(),
  );
  return (
    <div className="stack">
      <Filter t={t} value={q} change={search} />
      {!clients.length && (
        <small>
          {t(
            "Pelanggan didaftarkan melalui sebut harga.",
            "Clients are registered through quotations.",
          )}
        </small>
      )}
      {clients
        .filter((c) =>
          (c.name + c.contact).toLowerCase().includes(q.toLowerCase()),
        )
        .sort((a, b) =>
          (a.followUp || "9999").localeCompare(b.followUp || "9999"),
        )
        .map((c) => {
          const history = documents.filter((d) => d.client.id === c.id);
          return (
            <section key={c.id} className="stack">
              <h2>
                {c.name} · {c.contact}
              </h2>
              <div className="line">
                {t("Baki invois", "Invoices due")}
                <b>
                  {money(
                    history.reduce(
                      (v, d) => v + (d.invoiced ? d.amount - d.paid : 0),
                      0,
                    ),
                  )}
                </b>
              </div>
              {history.map((d) => (
                <div key={d.id} className="line">
                  {d.invoiced ? "INV" : "QUO"}-{d.number} · {d.description}
                  <b>{money(d.amount - d.paid)}</b>
                </div>
              ))}
              <form
                className="line"
                onSubmit={(e) => {
                  e.preventDefault();
                  void send("follow", {
                    clientId: c.id,
                    day: new FormData(e.currentTarget).get("day"),
                  });
                }}
              >
                <label>
                  {t("Tarikh susulan", "Follow-up")}
                  <input
                    type="date"
                    name="day"
                    defaultValue={c.followUp || ""}
                  />
                </label>
                <button disabled={busy}>{t("Simpan", "Save")}</button>
              </form>
              <small>
                {t(
                  "Sesiapa yang memegang pautan boleh membaca semua dokumen pelanggan ini selama 24 jam. Pautan baharu membatalkan pautan lama.",
                  "Anyone with the link can read all documents for this customer for 24 hours. Creating a new link invalidates the previous one.",
                )}
              </small>
              <div className="line">
                <button
                  disabled={busy}
                  onClick={() => send("share", { clientId: c.id })}
                >
                  {t("Jana pautan", "Generate link")}
                </button>
                <button
                  disabled={busy}
                  onClick={() => send("unshare", { clientId: c.id })}
                >
                  {t("Batalkan pautan", "Revoke link")}
                </button>
              </div>
              {shared === c.id && link && (
                <input
                  readOnly
                  aria-label="Portal URL"
                  onFocus={(e) => e.target.select()}
                  value={location.origin + "/portal#" + link}
                />
              )}
            </section>
          );
        })}
    </div>
  );
}
