import { ForbiddenException, ConflictException } from "@nestjs/common";
import type { User } from "../generated/client";
import { valid, digest, audit, Tx } from "./db";
import { text, integer } from "./values";
export const docs = ["quote", "invoice", "payment", "credit"];
export async function docView(tx: Tx, u: User) {
  if (!u.tenantId || u.role !== "OWNER") return {};
  const tenantId = u.tenantId;
  return {
    documents: await tx.document.findMany({
      where: { tenantId },
      orderBy: { createdAt: "desc" },
      include: {
        client: {
          select: {
            id: true,
            name: true,
            contact: true,
            followUp: true,
            portalExpiry: true,
          },
        },
        payments: { orderBy: { createdAt: "desc" } },
      },
    }),
  };
}
export async function documents(tx: Tx, u: User, b: Record<string, unknown>) {
  if (!u.tenantId || u.role !== "OWNER") throw new ForbiddenException();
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
  let amount = 0,
    reason = "";
  const documentId = kind === "quote" ? id : text(b.documentId);
  if (kind === "quote") {
    const name = text(b.name),
      contact = text(b.contact);
    const client = await tx.client.upsert({
      where: { tenantId_contact: { tenantId, contact } },
      create: { tenantId, name, contact },
      update: {},
    });
    valid(client.name === name);
    await tx.document.create({
      data: {
        tenantId,
        id,
        clientId: client.id,
        description: text(b.description),
        amount: integer(b.amount, 1),
      },
    });
  } else {
    const where = { tenantId_id: { tenantId, id: documentId } };
    const doc = await tx.document.findUnique({ where });
    valid(doc);
    if (kind === "invoice") {
      valid(!doc.invoiced);
      await tx.document.update({ where, data: { invoiced: new Date() } });
    } else {
      let method = "",
        original: string | null = null;
      if (kind === "payment") {
        amount = integer(b.amount, 1);
        method = text(b.method);
        valid(["BANK", "QR", "CARD", "CASH"].includes(method));
      } else {
        valid(kind === "credit");
        reason = text(b.reason);
        original = text(b.original);
        const previous = await tx.payment.findFirst({
          where: { tenantId, documentId, id: original, original: null },
        });
        valid(previous);
        amount = -previous.amount;
        method = previous.method;
      }
      valid(doc.paid + amount >= 0 && doc.paid + amount <= doc.amount);
      await tx.payment.create({
        data: { tenantId, id, documentId, amount, method, actor, original },
      });
      await tx.document.update({
        where,
        data: { paid: { increment: amount } },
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
      reason,
      cash: 0,
      card: 0,
      qr: 0,
      lines: [{ documentId, amount }],
    },
  });
  await audit(
    tx,
    actor,
    tenantId,
    kind.toUpperCase(),
    [documentId, amount, reason].join(" · "),
  );
}
