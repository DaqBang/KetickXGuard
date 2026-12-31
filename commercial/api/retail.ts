import { integer, text } from "./values";
import { serials, checkUnits } from "./stock";
import { ForbiddenException, ConflictException } from "@nestjs/common";
import type { User } from "../generated/client";
import { valid, Tx, digest, audit } from "./db";

type Line = {
  serials?: string[];
  sku: string;
  name: string;
  price: number;
  qty: number;
};
export const retailTypes = [
  "product",
  "open",
  "close",
  "sale",
  "void",
  "refund",
];
export async function retailView(tx: Tx, u: User) {
  if (!u.tenantId) return {};
  const tenantId = u.tenantId;
  const scope = u.role === "OWNER" ? {} : { actor: u.login };
  return {
    serials: await tx.serial.findMany({
      where: {
        tenantId,
        location: { in: u.role === "OWNER" ? ["STORE", "POS"] : ["POS"] },
      },
      select: { sku: true, serial: true, location: true },
    }),
    purchases:
      u.role === "OWNER"
        ? await tx.purchase.findMany({
            where: { tenantId },
            orderBy: { createdAt: "desc" },
          })
        : undefined,
    products: await tx.product.findMany({
      where: { tenantId },
      orderBy: { name: "asc" },
    }),
    shifts: await tx.shift.findMany({
      where: { tenantId, cashier: u.login },
      orderBy: { opened: "desc" },
      take: 5,
    }),
    receipts: await tx.operation.findMany({
      where: { tenantId, ...scope, kind: { in: ["sale", "void", "refund"] } },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        actor: true,
        id: true,
        kind: true,
        lines: true,
        cash: true,
        card: true,
        qr: true,
        createdAt: true,
        reason: true,
        original: true,
      },
    }),
  };
}
export async function retail(tx: Tx, u: User, b: Record<string, unknown>) {
  if (!u.tenantId) throw new ForbiddenException();
  const tenantId = u.tenantId,
    actor = u.login,
    kind = text(b.type),
    id = text(b.key),
    signature = digest(JSON.stringify(b));
  valid(/^[0-9a-f-]{36}$/.test(id));
  const existing = await tx.operation.findUnique({
    where: { tenantId_id: { tenantId, id } },
  });
  if (existing) {
    if (existing.signature !== signature) throw new ConflictException();
    return;
  }
  if (["product", "void", "refund"].includes(kind) && u.role !== "OWNER")
    throw new ForbiddenException();
  let lines: Line[] = [],
    cash = 0,
    card = 0,
    qr = 0,
    original: string | null = null,
    reason = "",
    shiftId: string | null = null;
  if (kind === "product") {
    const sku = text(b.sku).toUpperCase(),
      name = text(b.name),
      price = integer(b.price, 1),
      stock = integer(b.stock),
      minimum = integer(b.minimum);
    await tx.product.create({
      data: { tenantId, sku, name, price, stock, minimum },
    });
    lines = [{ sku, name, price, qty: stock }];
    reason = sku;
  } else if (kind === "open") {
    const opening = integer(b.opening);
    const shift = await tx.shift.create({
      data: { tenantId, cashier: actor, opening, expected: opening },
    });
    shiftId = shift.id;
    reason = String(opening);
  } else {
    const shift = await tx.shift.findFirst({
      where: { tenantId, cashier: actor, closed: null },
    });
    valid(shift && shift.id === b.shiftId);
    shiftId = shift.id;
    const where = { tenantId_id: { tenantId, id: shiftId } };
    if (kind === "close") {
      const counted = integer(b.counted);
      await tx.shift.update({ where, data: { closed: new Date(), counted } });
      reason = "MYR sen " + (counted - shift.expected);
    } else {
      if (kind === "sale") {
        valid(
          Array.isArray(b.items) && b.items.length > 0 && b.items.length <= 100,
        );
        const seen = new Set<string>();
        for (const item of b.items) {
          const sku = text(item.sku),
            qty = integer(item.qty, 1, 1000000);
          valid(!seen.has(sku));
          seen.add(sku);
          const product = await tx.product.findUnique({
            where: { tenantId_sku: { tenantId, sku } },
          });
          valid(
            product && product.stock >= qty && product.price === item.price,
          );
          const codes = serials(item.serials ?? []);
          await checkUnits(tx, tenantId, sku, "POS", product.stock, qty, codes);
          lines.push({
            sku,
            name: product.name,
            price: product.price,
            qty,
            serials: codes,
          });
        }
        cash = integer(b.cash);
        card = integer(b.card);
        qr = integer(b.qr);
        valid(
          cash + card + qr ===
            integer(
              lines.reduce((v, l) => v + l.qty * l.price, 0),
              1,
            ),
        );
      } else {
        valid(kind === "refund" || kind === "void");
        reason = text(b.reason);
        original = text(b.original);
        if (await tx.operation.findFirst({ where: { tenantId, original } }))
          throw new ConflictException();
        const source = await tx.operation.findFirst({
          where: { id: original, tenantId, kind: "sale" },
        });
        valid(source);
        if (kind === "void")
          valid(
            await tx.shift.findFirst({
              where: { tenantId, id: source.shiftId!, closed: null },
            }),
          );
        lines = source.lines as Line[];
        cash = -source.cash;
        card = -source.card;
        qr = -source.qr;
      }
      const register =
        kind === "void"
          ? (
              await tx.operation.findUniqueOrThrow({
                where: { tenantId_id: { tenantId, id: original! } },
              })
            ).shiftId!
          : shiftId;
      shiftId = register;
      const changed = await tx.shift.updateMany({
        where: {
          tenantId,
          id: register,
          closed: null,
          expected: { gte: -cash },
        },
        data: { expected: { increment: cash } },
      });
      valid(changed.count === 1);
    }
  }
  await tx.operation.create({
    data: {
      tenantId,
      id,
      actor,
      kind,
      lines,
      reason,
      cash,
      card,
      qr,
      signature,
      original,
      shiftId,
    },
  });
  for (const line of lines) {
    const units = kind === "sale" ? -line.qty : line.qty;
    if (kind !== "product") {
      const changed = await tx.product.updateMany({
        where: { tenantId, sku: line.sku, stock: { gte: -units } },
        data: { stock: { increment: units } },
      });
      valid(changed.count === 1);
    }
    if (line.serials?.length) {
      const sold = kind === "sale";
      const update = await tx.serial.updateMany({
        where: {
          tenantId,
          sku: line.sku,
          serial: { in: line.serials },
          location: sold ? "POS" : "SOLD",
          sale: sold ? null : original,
        },
        data: { location: sold ? "SOLD" : "POS", sale: sold ? id : null },
      });
      valid(update.count === line.serials.length);
    }
    await tx.movement.create({
      data: { tenantId, operationId: id, sku: line.sku, units },
    });
  }
  await audit(
    tx,
    actor,
    tenantId,
    kind.toUpperCase(),
    [id, original, reason, cash + card + qr]
      .filter((v) => v !== null)
      .join(" · "),
  );
}
