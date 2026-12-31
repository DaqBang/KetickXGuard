import { ForbiddenException } from "@nestjs/common";
import { valid, audit, Tx, random } from "./db";
import type { User } from "../generated/client";
import { integer, text } from "./values";
export const hrTypes = ["clockIn", "clockOut", "leave", "decide", "payroll"];
export async function hrView(tx: Tx, u: User) {
  if (!u.tenantId) return {};
  const where = {
    tenantId: u.tenantId,
    ...(u.role === "OWNER" ? {} : { employee: u.login }),
  };
  return {
    attendance: await tx.attendance.findMany({
      where,
      orderBy: { start: "desc" },
    }),
    leave: await tx.leave.findMany({ where, orderBy: { start: "desc" } }),
    payroll: await tx.payroll.findMany({ where, orderBy: { month: "desc" } }),
  };
}
function date(value: unknown) {
  const s = text(value);
  valid(
    /^\d{4}-\d\d-\d\d$/.test(s) && new Date(s).toISOString().slice(0, 10) === s,
  );
  return s;
}
export async function hr(tx: Tx, u: User, b: Record<string, unknown>) {
  if (!u.tenantId) throw new ForbiddenException();
  const tenantId = u.tenantId,
    employee = u.login;
  let detail = employee;
  if (b.type === "clockIn") {
    await tx.attendance.create({ data: { tenantId, employee } });
  } else if (b.type === "clockOut") {
    const r = await tx.attendance.updateMany({
      where: { tenantId, employee, end: null },
      data: { end: new Date() },
    });
    valid(r.count === 1);
  } else if (b.type === "leave") {
    const start = date(b.start),
      end = date(b.end);
    valid(start <= end);
    valid(
      !(await tx.leave.findFirst({
        where: {
          tenantId,
          employee,
          start: { lte: end },
          end: { gte: start },
          OR: [{ decision: null }, { decision: "APPROVED" }],
        },
      })),
    );
    await tx.leave.create({
      data: { tenantId, employee, start, end, reason: text(b.reason) },
    });
  } else {
    if (u.role !== "OWNER") throw new ForbiddenException();
    if (b.type === "decide") {
      const id = text(b.id),
        decision = text(b.decision);
      valid(["APPROVED", "DECLINED"].includes(decision));
      const r = await tx.leave.updateMany({
        where: { tenantId, id, decision: null },
        data: { decision },
      });
      valid(r.count === 1);
      detail = id + " " + decision;
    } else {
      const target = text(b.employee),
        month = text(b.month),
        gross = integer(b.gross, 1),
        deductions = integer(b.deductions, 0, gross);
      valid(/^\d{4}-(0[1-9]|1[012])$/.test(month));
      valid(await tx.user.findFirst({ where: { tenantId, login: target } }));
      await tx.payroll.create({
        data: {
          tenantId,
          employee: target,
          month,
          gross,
          deductions,
          note: text(b.note),
        },
      });
      detail = target + " " + month;
      const day = new Date(Date.now() + 28800000).toISOString().slice(0, 10);
      valid(
        !(await tx.closing.findFirst({
          where: { tenantId, day: { gte: day } },
        })),
      );
      await tx.journal.create({
        data: {
          tenantId,
          actor: employee,
          day,
          source: random(),
          entry: 1,
          debit: "Wages",
          credit: "Payables",
          value: gross,
          memo: "Payroll " + month,
        },
      });
    }
  }
  await audit(tx, employee, tenantId, String(b.type).toUpperCase(), detail);
}
