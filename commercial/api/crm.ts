import { checkParent } from "./branches";
import { ForbiddenException } from "@nestjs/common";
import { random, digest, db, audit, Tx, valid } from "./db";
import type { User } from "../generated/client";
import { text } from "./values";
export async function crm(tx: Tx, u: User, b: Record<string, unknown>) {
  if (u.role !== "OWNER" || !u.tenantId) throw new ForbiddenException();
  const tenantId = u.tenantId,
    id = text(b.clientId);
  const where = { tenantId_id: { tenantId, id } };
  const token = b.type === "share" ? random() : null;
  if (b.type === "follow") {
    const day = b.day;
    valid(
      typeof day === "string" &&
        (!day ||
          (/^\d{4}-\d\d-\d\d$/.test(day) &&
            new Date(day).toISOString().slice(0, 10) === day)),
    );
    await tx.client.update({ where, data: { followUp: day || null } });
  } else {
    await tx.client.update({
      where,
      data: {
        portalHash: token ? digest(token) : null,
        portalExpiry: token ? new Date(Date.now() + 86400000) : null,
      },
    });
  }
  await audit(tx, u.login, tenantId, String(b.type).toUpperCase(), id);
  return token ? { link: token, shared: id } : {};
}
export async function portal(token: unknown) {
  valid(typeof token === "string" && /^[a-f0-9]{64}$/.test(token));
  const client = await db.client.findUnique({
    where: { portalHash: digest(token) },
    include: {
      tenant: { include: { parent: true } },
      documents: {
        orderBy: { createdAt: "desc" },
        select: {
          amount: true,
          description: true,
          invoiced: true,
          number: true,
          paid: true,
        },
      },
    },
  });
  if (
    !client ||
    !client.portalExpiry ||
    client.portalExpiry <= new Date() ||
    client.tenant.status === "SUSPENDED" ||
    client.tenant.expiresAt <= new Date()
  )
    throw new ForbiddenException();
  checkParent(client.tenant);
  return {
    company: client.tenant.name,
    customer: client.name,
    documents: client.documents,
  };
}
