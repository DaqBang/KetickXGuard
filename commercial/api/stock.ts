import { ConflictException, ForbiddenException } from "@nestjs/common";
import { audit, digest, Tx, valid } from "./db";
import type { User } from "../generated/client";
import { integer, text } from "./values";
export const stockTypes = ["order", "receive", "transfer", "count"];
export function serials(value: unknown) {
  valid(Array.isArray(value) && value.length <= 200);
  const list = value.map((s) => text(s).toUpperCase());
  valid(list.length === new Set(list).size);
  return list;
}
export async function checkUnits(
  tx: Tx,
  tenantId: string,
  sku: string,
  location: string,
  balance: number,
  qty: number,
  codes: string[],
) {
  const where = { tenantId, sku, location };
  const tracked = await tx.serial.count({ where });
  valid(
    qty <= balance &&
      codes.length <= qty &&
      qty - codes.length <= balance - tracked,
  );
  if (codes.length)
    valid(
      (await tx.serial.count({
        where: { ...where, serial: { in: codes } },
      })) === codes.length,
    );
}
export async function stock(tx: Tx, u: User, b: Record<string, unknown>) {
  if (!u.tenantId || u.role !== "OWNER") throw new ForbiddenException();
  const tenantId = u.tenantId,
    id = text(b.key),
    kind = text(b.type),
    sku = text(b.sku),
    actor = u.login,
    signature = digest(JSON.stringify(b));
  valid(/^[0-9a-f-]{36}$/.test(id));
  const old = await tx.operation.findUnique({
    where: { tenantId_id: { tenantId, id } },
  });
  if (old) {
    if (old.signature !== signature) throw new ConflictException();
    return;
  }
  const product = await tx.product.findUnique({
    where: { tenantId_sku: { tenantId, sku } },
  });
  valid(product);
  const qty = integer(b.qty, kind === "count" ? 0 : 1, 1000000),
    codes = serials(b.serials ?? []);
  const where = { tenantId_sku: { tenantId, sku } };
  let delta = 0,
    reserve = 0,
    reason = "";
  if (kind === "order") {
    const supplier = text(b.supplier),
      cost = integer(b.cost, 1);
    await tx.purchase.create({
      data: { tenantId, id, sku, units: qty, supplier, cost },
    });
    reason = supplier;
  } else if (kind === "receive") {
    const purchaseId = text(b.purchaseId);
    const po = await tx.purchase.findUnique({
      where: { tenantId_id: { tenantId, id: purchaseId } },
    });
    valid(
      po &&
        po.sku === sku &&
        po.received + qty <= po.units &&
        (!codes.length || codes.length === qty),
    );
    await tx.purchase.update({
      where: { tenantId_id: { tenantId, id: purchaseId } },
      data: { received: { increment: qty } },
    });
    if (codes.length)
      await tx.serial.createMany({
        data: codes.map((serial) => ({
          serial,
          tenantId,
          sku,
          purchaseId,
          location: "STORE",
        })),
      });
    reserve = qty;
    reason = purchaseId;
  } else if (kind === "transfer") {
    const from = b.from;
    valid(from === "STORE" || from === "POS");
    const to = from === "STORE" ? "POS" : "STORE";
    await checkUnits(
      tx,
      tenantId,
      sku,
      from,
      from === "STORE" ? product.reserve : product.stock,
      qty,
      codes,
    );
    if (codes.length)
      await tx.serial.updateMany({
        where: { tenantId, sku, location: from, serial: { in: codes } },
        data: { location: to },
      });
    delta = from === "STORE" ? qty : -qty;
    reserve = -delta;
    reason = from + " → " + to;
  } else {
    valid(kind === "count" && b.expected === product.stock);
    valid(
      qty >=
        (await tx.serial.count({ where: { tenantId, sku, location: "POS" } })),
    );
    delta = qty - product.stock;
    reason = text(b.reason);
  }
  await tx.product.update({
    where,
    data: { stock: { increment: delta }, reserve: { increment: reserve } },
  });
  await tx.operation.create({
    data: {
      tenantId,
      id,
      kind,
      actor,
      reason,
      signature,
      cash: 0,
      card: 0,
      qr: 0,
      lines: [{ sku, qty, delta, reserve, codes }],
    },
  });
  await tx.movement.create({
    data: { tenantId, operationId: id, sku, units: delta },
  });
  await audit(
    tx,
    actor,
    tenantId,
    kind.toUpperCase(),
    [sku, qty, reason, id].join(" · "),
  );
}
