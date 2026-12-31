"use client";
import { money } from "./ui";
import { type DocumentProps, useAction } from "./documents";
import type { RetailData } from "./retail";
export type Job = {
  approvedAt?: string;
  id: string;
  documentId: string;
  technician: string;
  day: string;
  stage: number;
  cost: number;
  evidence: string;
  warranty: string;
  materials: { sku: string; qty: number; codes: string[] }[];
  document: {
    number: number;
    description: string;
    client: { name: string; contact: string };
  };
};
export function Jobs({
  t,
  jobs,
  users,
  products,
  documents,
  busy,
  send,
}: DocumentProps &
  RetailData & { jobs: Job[]; users?: { login: string; enabled: boolean }[] }) {
  const submit = useAction(send);
  return (
    <div className="stack">
      {users && (
        <section className="stack">
          <h2>{t("Jadualkan kerja", "Schedule work")}</h2>
          <form
            className="columns"
            onSubmit={(e) => {
              e.preventDefault();
              void submit(
                "schedule",
                Object.fromEntries(new FormData(e.currentTarget)),
              );
            }}
          >
            <label>
              {t("Dokumen pelanggan", "Customer document")}
              <select name="documentId" required>
                {documents
                  .filter((d) => !jobs.some((j) => j.documentId === d.id))
                  .map((d) => (
                    <option key={d.id} value={d.id}>
                      #{d.number} · {d.client.name} · {d.description}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              {t("Juruteknik", "Technician")}
              <select required name="technician">
                {users
                  .filter((u) => u.enabled)
                  .map((u) => (
                    <option key={u.login}>{u.login}</option>
                  ))}
              </select>
            </label>
            <label>
              {t("Tarikh", "Date")}
              <input type="date" name="day" required />
            </label>
            <button disabled={busy} className="primary">
              {t("Jadualkan", "Schedule")}
            </button>
          </form>
        </section>
      )}
      {jobs.map((j) => (
        <section key={j.id} className="stack">
          <div className="line">
            <h2>
              #{j.document.number} · {j.document.client.name}
            </h2>
            <span className="chip">
              {
                [
                  t("Dijadualkan", "Scheduled"),
                  t("Dalam kerja", "In progress"),
                  t("Siap", "Completed"),
                ][j.stage]
              }
            </span>
          </div>
          <p>
            {j.day} · {j.technician} · {j.document.client.contact}
          </p>
          <b>{j.document.description}</b>
          {j.materials.map((m, i) => (
            <small key={i}>
              {m.sku} × {m.qty} · {m.codes.join(", ")}
            </small>
          ))}
          {j.stage === 0 && (
            <button
              disabled={busy}
              onClick={() => submit("start", { jobId: j.id })}
            >
              {t("Mula kerja", "Start job")}
            </button>
          )}
          {j.stage === 1 && (
            <div className="columns">
              <form
                className="stack"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const f = e.currentTarget,
                    d = new FormData(f);
                  if (
                    await submit("use", {
                      jobId: j.id,
                      sku: d.get("sku"),
                      qty: Number(d.get("qty")),
                      serials: String(d.get("serials"))
                        .split(",")
                        .map((s) => s.trim())
                        .filter(Boolean),
                    })
                  )
                    f.reset();
                }}
              >
                <label>
                  SKU
                  <select required name="sku">
                    {products
                      ?.filter((p) => p.stock > 0)
                      .map((p) => (
                        <option key={p.sku} value={p.sku}>
                          {p.name} · {p.stock}
                        </option>
                      ))}
                  </select>
                </label>
                <label>
                  {t("Kuantiti", "Quantity")}
                  <input type="number" name="qty" min="1" required />
                </label>
                <label>
                  {t("Nombor siri dipisahkan koma", "Comma-separated serials")}
                  <input name="serials" />
                </label>
                <button disabled={busy}>
                  {t("Guna stok kaunter", "Issue counter stock")}
                </button>
              </form>
              <form
                className="stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  const d = new FormData(e.currentTarget);
                  void submit("finish", {
                    jobId: j.id,
                    warranty: d.get("warranty"),
                    evidence: d.get("evidence"),
                    cost: Math.round(Number(d.get("cost")) * 100),
                  });
                }}
              >
                <label>
                  {t("Rujukan bukti kerja", "Evidence reference")}
                  <input name="evidence" required maxLength={120} />
                </label>
                <label>
                  {t("Tamat waranti", "Warranty end")}
                  <input type="date" name="warranty" min={j.day} required />
                </label>
                <label>
                  {t("Jumlah kos kerja", "Total job cost")} (RM)
                  <input
                    name="cost"
                    type="number"
                    min="0"
                    step=".01"
                    required
                  />
                </label>
                <button className="primary" disabled={busy}>
                  {t("Selesaikan kerja", "Complete job")}
                </button>
              </form>
            </div>
          )}
          {j.stage === 2 && (
            <div className="line">
              <span>
                {j.evidence} · {money(j.cost)}
              </span>
              {t("Waranti hingga", "Warranty until")} {j.warranty}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
