"use client";
import { money } from "./ui";
import type { DocumentProps } from "./documents";
export type Alert = {
  rule: string;
  value: number;
  count: number;
  operationId: string;
  createdAt: string;
  operation: { actor: string; reason: string; original?: string; kind: string };
  result?: string;
  reviewedBy?: string;
};
export function Guardian({
  t,
  busy,
  send,
  alerts,
}: { alerts: Alert[] } & Pick<DocumentProps, "send" | "busy" | "t">) {
  const names: Record<string, string> = {
    close: t("Beza tunai", "Cash discrepancy"),
    count: t("Pelarasan stok", "Stock adjustment"),
    credit: t("Pembalikan bayaran", "Payment reversal"),
    repeated: t("Pembalikan berulang", "Repeated reversals"),
    refund: t("Pulangan", "Refund"),
    void: t("Pembatalan", "Void"),
  };
  return (
    <div className="stack">
      <div role="status" className="notice">
        {t("Menunggu semakan", "Awaiting review")} ·{" "}
        {alerts.filter((a) => !a.result).length}
      </div>
      {alerts.map((a) => (
        <section key={a.operationId} className="stack">
          <div className="line">
            <h2>{names[a.rule]}</h2>
            <b>{a.rule === "count" ? a.value + " unit" : money(a.value)}</b>
          </div>
          <small>
            {new Date(a.createdAt).toLocaleString("en-MY", {
              timeZone: "Asia/Kuala_Lumpur",
            })}{" "}
            · {a.operation.actor} · {a.operation.kind}
          </small>
          <p>{a.operation.reason}</p>
          <small>ID · {a.operationId}</small>
          {a.operation.original && (
            <small>
              {t("Asal", "Original")} · {a.operation.original}
            </small>
          )}
          {["void", "refund"].includes(a.operation.kind) && (
            <p>
              {t(
                "Pembatalan dan pulangan dalam 30 minit",
                "Voids and refunds in 30 minutes",
              )}{" "}
              · {a.count}
            </p>
          )}
          {a.result ? (
            <p>
              {t("Disemak", "Reviewed")} · {a.reviewedBy} · {a.result}
            </p>
          ) : (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                void send("review", {
                  id: a.operationId,
                  result: new FormData(e.currentTarget).get("result"),
                });
              }}
            >
              <label>
                {t("Hasil semakan", "Review finding")}
                <input required maxLength={120} name="result" />
              </label>
              <button disabled={busy}>
                {t("Selesaikan semakan", "Close review")}
              </button>
            </form>
          )}
        </section>
      ))}
    </div>
  );
}
