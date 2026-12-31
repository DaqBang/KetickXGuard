import type { User } from "../generated/client";
import { audit, valid, Tx } from "./db";
import { integer, text } from "./values";
import { ForbiddenException } from "@nestjs/common";
export const accounts = [
  "Cash",
  "Bank",
  "Card clearing",
  "QR clearing",
  "Receivables",
  "Inventory",
  "Equipment",
  "Payables",
  "Deposits",
  "Capital",
  "Sales",
  "Service income",
  "Cost of sales",
  "Wages",
  "Expenses",
];
const today = () =>
  new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
export async function balances(tx: Tx, u: User) {
  if (u.role !== "OWNER" || !u.tenantId) return {};
  const where = { tenantId: u.tenantId };
  return {
    ledger: await tx.journal.findMany({
      where,
      orderBy: [{ day: "desc" }, { createdAt: "desc" }, { entry: "asc" }],
    }),
    accounts,
    closing: await tx.closing.findFirst({ where, orderBy: { day: "desc" } }),
  };
}
function dayValue(value: unknown) {
  const day = text(value);
  valid(
    /^\d{4}-\d\d-\d\d$/.test(day) &&
      new Date(day).toISOString().slice(0, 10) === day &&
      day <= today(),
  );
  return day;
}
export async function books(tx: Tx, u: User, b: Record<string, unknown>) {
  const tenantId = u.tenantId;
  if (!tenantId || u.role !== "OWNER") throw new ForbiddenException();
  const actor = u.login,
    day = dayValue(b.day);
  const last = await tx.closing.findFirst({
    where: { tenantId },
    orderBy: { day: "desc" },
  });
  valid(!last || day > last.day);
  if (b.type === "seal") {
    valid(day < today());
    const balance = integer(b.balance, -1000000000);
    const rows = await tx.journal.findMany({
      where: {
        tenantId,
        day: { lte: day },
        OR: [{ debit: "Bank" }, { credit: "Bank" }],
      },
    });
    valid(
      rows.reduce(
        (v, r) => v + (r.debit === "Bank" ? r.value : -r.value),
        0,
      ) === balance,
    );
    await tx.closing.create({ data: { tenantId, day, balance, actor } });
    await audit(tx, actor, tenantId, "PERIOD_CLOSE", day + " · " + balance);
    return;
  }
  const debit = text(b.debit),
    credit = text(b.credit),
    value = integer(b.value, 1),
    memo = text(b.memo),
    source = text(b.key);
  valid(
    debit !== credit && accounts.includes(debit) && accounts.includes(credit),
  );
  valid(/^[a-f0-9-]{36}$/.test(source));
  const existing = await tx.journal.findUnique({
    where: { tenantId_source_entry: { tenantId, source, entry: 0 } },
  });
  if (existing) {
    valid(
      existing.actor === actor &&
        existing.debit === debit &&
        existing.credit === credit &&
        existing.value === value &&
        existing.memo === memo &&
        existing.day === day,
    );
    return;
  }
  await tx.journal.create({
    data: {
      tenantId,
      day,
      debit,
      credit,
      value,
      memo,
      source,
      actor,
      entry: 0,
    },
  });
  await audit(tx, actor, tenantId, "JOURNAL", source + " · " + memo);
}
export async function post(tx: Tx, u: User, b: Record<string, unknown>) {
  if (
    !u.tenantId ||
    ![
      "sale",
      "void",
      "refund",
      "payment",
      "credit",
      "invoice",
      "receive",
    ].includes(String(b.type))
  )
    return;
  const tenantId = u.tenantId,
    source = text(b.key);
  if (await tx.journal.findFirst({ where: { tenantId, source } })) return;
  const op = await tx.operation.findUniqueOrThrow({
    where: { tenantId_id: { tenantId, id: source } },
  });
  const day = new Date(+op.createdAt + 28800000).toISOString().slice(0, 10);
  const last = await tx.closing.findFirst({
    where: { tenantId },
    orderBy: { day: "desc" },
  });
  valid(!last || day > last.day);
  let entry = 1;
  async function pair(debit: string, credit: string, value: number) {
    if (!value) return;
    if (value < 0) [debit, credit] = [credit, debit];
    await tx.journal.create({
      data: {
        tenantId: op.tenantId,
        source,
        entry: entry++,
        day,
        debit,
        credit,
        value: integer(Math.abs(value), 1, 2147483647),
        actor: u.login,
        memo: op.kind,
      },
    });
  }
  if (op.kind === "invoice") {
    const doc = await tx.document.findUniqueOrThrow({
      where: { tenantId_id: { tenantId, id: text(b.documentId) } },
    });
    await pair("Receivables", "Service income", doc.amount);
    await pair("Deposits", "Receivables", doc.paid);
  } else if (op.kind === "payment" || op.kind === "credit") {
    const p = await tx.payment.findUniqueOrThrow({
      where: { tenantId_id: { tenantId, id: source } },
      include: { document: true },
    });
    const method: Record<string, string> = {
      BANK: "Bank",
      CASH: "Cash",
      CARD: "Card clearing",
      QR: "QR clearing",
    };
    await pair(
      method[p.method],
      p.document.invoiced ? "Receivables" : "Deposits",
      p.amount,
    );
  } else if (op.kind === "receive") {
    const po = await tx.purchase.findUniqueOrThrow({
      where: { tenantId_id: { tenantId, id: op.reason } },
    });
    await pair("Inventory", "Payables", po.cost * integer(b.qty, 1));
  } else {
    await pair("Cash", "Sales", op.cash);
    await pair("Card clearing", "Sales", op.card);
    await pair("QR clearing", "Sales", op.qr);
  }
}
