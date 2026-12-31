import type { User } from "../generated/client";
import { audit, Tx, valid } from "./db";
import { text } from "./values";
import { ForbiddenException } from "@nestjs/common";
const localDay = (x: number) =>
  new Date(x + 28800000).toISOString().slice(0, 10);
export async function summary(tx: Tx, u: User) {
  if (!u.tenantId || u.role !== "OWNER") return {};
  const tenantId = u.tenantId,
    now = Date.now();
  const days = Array.from({ length: 7 }, (_, i) => ({
    day: localDay(now - (6 - i) * 86400000),
    net: 0,
    count: 0,
  }));
  const ops = await tx.operation.findMany({
    where: {
      tenantId,
      kind: { in: ["sale", "refund", "void"] },
      createdAt: { gte: new Date(days[0].day + "T00:00:00+08:00") },
    },
    select: { kind: true, cash: true, card: true, qr: true, createdAt: true },
  });
  for (const op of ops) {
    const d = days.find((d) => d.day === localDay(+op.createdAt));
    if (d) {
      d.net += op.cash + op.card + op.qr;
      if (op.kind === "sale") d.count++;
    }
  }
  return { days };
}
export async function approve(tx: Tx, u: User, b: Record<string, unknown>) {
  if (!u.tenantId || u.role !== "OWNER") throw new ForbiddenException();
  const id = text(b.id);
  const r = await tx.job.updateMany({
    where: { tenantId: u.tenantId, id, stage: 2, approvedAt: null },
    data: { approvedAt: new Date() },
  });
  valid(r.count === 1);
  await audit(tx, u.login, u.tenantId, "JOB_APPROVED", id);
}
