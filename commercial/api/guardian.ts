import { ForbiddenException } from "@nestjs/common";
import { Tx, audit, valid } from "./db";
import { text } from "./values";
import type { User } from "../generated/client";
export const rules = ["void", "refund", "count", "credit", "close"];
export async function evaluate(tx: Tx, u: User, b: Record<string, unknown>) {
  if (!u.tenantId || !rules.includes(String(b.type))) return;
  const tenantId = u.tenantId,
    operationId = text(b.key);
  const op = await tx.operation.findUniqueOrThrow({
    where: { tenantId_id: { tenantId, id: operationId } },
    include: { alert: true, shift: true, moves: true },
  });
  if (op.alert) return;
  let rule = op.kind,
    value = op.cash + op.card + op.qr,
    count = 1;
  if (rule === "close") {
    value = op.shift!.counted! - op.shift!.expected;
    if (!value) return;
  } else if (rule === "count") {
    value = op.moves[0].units;
    if (!value) return;
  } else if (rule === "credit") {
    value = (
      await tx.payment.findUniqueOrThrow({
        where: { tenantId_id: { tenantId, id: operationId } },
      })
    ).amount;
  } else {
    count = await tx.operation.count({
      where: {
        tenantId,
        kind: { in: ["refund", "void"] },
        createdAt: {
          gte: new Date(op.createdAt.getTime() - 1800000),
          lte: op.createdAt,
        },
      },
    });
    if (count >= 3) rule = "repeated";
  }
  await tx.alert.create({
    data: { tenantId, operationId, rule, value, count },
  });
  await audit(tx, u.login, tenantId, "GUARDIAN", rule + " · " + operationId);
}
export async function review(tx: Tx, u: User, b: Record<string, unknown>) {
  if (!u.tenantId || u.role !== "OWNER") throw new ForbiddenException();
  const tenantId = u.tenantId,
    operationId = text(b.id),
    result = text(b.result);
  const changed = await tx.alert.updateMany({
    where: { tenantId, operationId, result: null },
    data: { result, reviewedBy: u.login, reviewedAt: new Date() },
  });
  valid(changed.count === 1);
  await audit(tx, u.login, tenantId, "REVIEW", operationId + " · " + result);
}
export async function alerts(tx: Tx, u: User) {
  if (u.role !== "OWNER" || !u.tenantId) return {};
  const tenantId = u.tenantId;
  return {
    alerts: await tx.alert.findMany({
      where: { tenantId },
      orderBy: { createdAt: "desc" },
      include: {
        operation: {
          select: { actor: true, reason: true, original: true, kind: true },
        },
      },
    }),
  };
}
