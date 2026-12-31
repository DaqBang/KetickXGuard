import { ForbiddenException, ConflictException } from "@nestjs/common";
import type { User } from "../generated/client";
import { valid, digest, audit, Tx } from "./db";
import { text, integer } from "./values";
import { serials, checkUnits } from "./stock";
export const jobTypes = ["schedule", "start", "use", "finish"];
function date(v: unknown) {
  const value = text(v);
  valid(
    /^\d{4}-\d\d-\d\d$/.test(value) &&
      new Date(value).toISOString().slice(0, 10) === value,
  );
  return value;
}
export async function jobsView(tx: Tx, u: User) {
  if (!u.tenantId) return {};
  return {
    jobs: await tx.job.findMany({
      where: {
        tenantId: u.tenantId,
        ...(u.role === "OWNER" ? {} : { technician: u.login }),
      },
      orderBy: { day: "asc" },
      include: {
        document: {
          select: {
            number: true,
            description: true,
            client: { select: { name: true, contact: true } },
          },
        },
      },
    }),
  };
}
export async function job(tx: Tx, u: User, b: Record<string, unknown>) {
  if (!u.tenantId) throw new ForbiddenException();
  const tenantId = u.tenantId,
    id = text(b.key),
    actor = u.login,
    kind = text(b.type),
    signature = digest(JSON.stringify(b));
  valid(/^[0-9a-f-]{36}$/.test(id));
  const old = await tx.operation.findUnique({
    where: { tenantId_id: { tenantId, id } },
  });
  if (old) {
    if (old.signature !== signature) throw new ConflictException();
    return;
  }
  const jobId = kind === "schedule" ? id : text(b.jobId);
  let note = jobId,
    units = 0,
    sku = "";
  if (kind === "schedule") {
    if (u.role !== "OWNER") throw new ForbiddenException();
    const technician = text(b.technician),
      day = date(b.day);
    valid(
      await tx.user.findFirst({
        where: { tenantId, login: technician, enabled: true },
      }),
    );
    const documentId = text(b.documentId);
    await tx.job.create({
      data: { tenantId, id, documentId, technician, day, materials: [] },
    });
    note += " · " + day + " · " + technician;
  } else {
    const where = { tenantId_id: { tenantId, id: jobId } };
    const current = await tx.job.findUnique({ where });
    valid(current);
    if (u.role !== "OWNER" && current.technician !== actor)
      throw new ForbiddenException();
    if (kind === "start") {
      valid(current.stage === 0);
      await tx.job.update({ where, data: { stage: 1 } });
    } else if (kind === "use") {
      valid(current.stage === 1);
      sku = text(b.sku);
      const qty = integer(b.qty, 1, 100000),
        codes = serials(b.serials ?? []);
      const product = await tx.product.findUnique({
        where: { tenantId_sku: { tenantId, sku } },
      });
      valid(product);
      await checkUnits(tx, tenantId, sku, "POS", product.stock, qty, codes);
      units = -qty;
      await tx.product.update({
        where: { tenantId_sku: { tenantId, sku } },
        data: { stock: { decrement: qty } },
      });
      if (codes.length)
        await tx.serial.updateMany({
          where: { tenantId, sku, serial: { in: codes } },
          data: { location: "JOB" },
        });
      const materials = Array.isArray(current.materials)
        ? current.materials
        : [];
      await tx.job.update({
        where,
        data: {
          materials: JSON.parse(
            JSON.stringify([...materials, { sku, qty, codes }]),
          ),
        },
      });
      note += " · " + sku + " × " + qty;
    } else {
      valid(kind === "finish" && current.stage === 1);
      const warranty = date(b.warranty);
      valid(warranty >= current.day);
      await tx.job.update({
        where,
        data: {
          stage: 2,
          evidence: text(b.evidence),
          warranty,
          cost: integer(b.cost),
        },
      });
    }
  }
  await tx.operation.create({
    data: {
      tenantId,
      id,
      kind,
      signature,
      actor,
      reason: note,
      cash: 0,
      card: 0,
      qr: 0,
      lines: [{ jobId, sku, units }],
    },
  });
  if (units)
    await tx.movement.create({
      data: { tenantId, operationId: id, sku, units },
    });
  await audit(tx, actor, tenantId, kind.toUpperCase(), note);
}
