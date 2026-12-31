import { ForbiddenException, ConflictException } from "@nestjs/common";
import { valid, Tx, hash, username, audit } from "./db";
import type { User, Tenant } from "../generated/client";
import { text } from "./values";
export function checkParent(tenant: { parent?: Tenant | null } | null) {
  if (
    tenant?.parent &&
    (tenant.parent.status === "SUSPENDED" ||
      tenant.parent.expiresAt <= new Date())
  )
    throw new ForbiddenException();
}
export async function branches(tx: Tx, u: User & { tenant: Tenant | null }) {
  if (
    u.role !== "OWNER" ||
    !u.tenant ||
    u.tenant.parentId ||
    !u.tenant.branchLimit
  )
    return {};
  const parentId = u.tenant.id;
  const units = await tx.tenant.findMany({
    where: { OR: [{ id: parentId }, { parentId }] },
    select: { id: true, name: true, status: true, expiresAt: true },
    orderBy: { createdAt: "asc" },
  });
  const day = new Date(Date.now() + 28800000).toISOString().slice(0, 10);
  const grouped = await tx.operation.groupBy({
    by: ["tenantId"],
    where: {
      tenantId: { in: units.map((x) => x.id) },
      kind: { in: ["sale", "refund", "void"] },
      createdAt: { gte: new Date(day + "T00:00:00+08:00") },
    },
    _sum: { cash: true, card: true, qr: true },
  });
  return {
    limit: u.tenant.branchLimit,
    branches: units.map((unit) => {
      const row = grouped.find((x) => x.tenantId === unit.id)?._sum;
      return {
        ...unit,
        net: (row?.cash || 0) + (row?.card || 0) + (row?.qr || 0),
      };
    }),
  };
}
export async function createBranch(
  tx: Tx,
  u: User & { tenant: Tenant | null },
  b: Record<string, unknown>,
) {
  if (!u.tenant || u.tenant.parentId || u.role !== "OWNER")
    throw new ForbiddenException();
  const parentId = u.tenant.id;
  if ((await tx.tenant.count({ where: { parentId } })) >= u.tenant.branchLimit)
    throw new ConflictException();
  const name = text(b.name);
  await tx.tenant.create({
    data: {
      parentId,
      name,
      status: u.tenant.status,
      seats: u.tenant.seats,
      expiresAt: u.tenant.expiresAt,
      users: {
        create: {
          login: username(b.login),
          role: "OWNER",
          hash: await hash(b.password),
        },
      },
    },
  });
  await audit(tx, u.login, parentId, "BRANCH_CREATED", name);
}
