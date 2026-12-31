import { ForbiddenException, ConflictException } from "@nestjs/common";
import { hash, audit, valid, username, Tx } from "./db";
import type { User } from "../generated/client";
type Payload = Record<string, unknown>;
function license(b: Payload) {
  const seats = Number(b.seats),
    days = Number(b.days);
  valid(Number.isInteger(seats) && seats >= 1 && seats <= 1000);
  valid(Number.isInteger(days) && days >= 1 && days <= 3660);
  const status = b.status;
  const branchLimit =
    b.branchLimit === undefined ? undefined : Number(b.branchLimit);
  valid(
    branchLimit === undefined ||
      (Number.isInteger(branchLimit) && branchLimit >= 0 && branchLimit <= 50),
  );
  valid(status === "TRIAL" || status === "ACTIVE");
  return {
    branchLimit,
    seats,
    status,
    expiresAt: new Date(Date.now() + days * 86400000),
  } as const;
}
export async function manage(tx: Tx, u: User, b: Payload) {
  if (u.role === "PLATFORM") {
    if (b.type === "create") {
      valid(
        typeof b.name === "string" && b.name.trim() && b.name.length <= 100,
      );
      const tenant = await tx.tenant.create({
        data: {
          name: b.name.trim(),
          ...license(b),
          users: {
            create: {
              login: username(b.login),
              role: "OWNER",
              hash: await hash(b.password),
            },
          },
        },
      });
      await audit(tx, u.login, tenant.id, "CREATE", tenant.name);
      return;
    }
    if (b.type === "license" || b.type === "suspend") {
      valid(typeof b.id === "string");
      const tenantId = b.id;
      if (b.type === "suspend") {
        await tx.tenant.update({
          where: { id: tenantId },
          data: { status: "SUSPENDED" },
        });
        await tx.session.deleteMany({
          where: {
            user: { OR: [{ tenantId }, { tenant: { parentId: tenantId } }] },
          },
        });
        await audit(tx, u.login, tenantId, "SUSPEND", "");
      } else {
        const data = license(b);
        if (
          data.branchLimit !== undefined &&
          (await tx.tenant.count({ where: { parentId: tenantId } })) >
            data.branchLimit
        )
          throw new ConflictException();
        if (
          (await tx.user.count({ where: { tenantId, enabled: true } })) >
          data.seats
        )
          throw new ConflictException();
        await tx.tenant.update({ where: { id: tenantId }, data });
        await audit(tx, u.login, tenantId, "LICENSE", JSON.stringify(data));
      }
      return;
    }
  }
  if (
    u.role === "OWNER" &&
    u.tenantId &&
    ["invite", "enable", "disable"].includes(String(b.type))
  ) {
    const tenantId = u.tenantId,
      login = username(b.login);
    const tenant = await tx.tenant.findUniqueOrThrow({
      where: { id: tenantId },
    });
    if (
      b.type !== "disable" &&
      (await tx.user.count({ where: { tenantId, enabled: true } })) >=
        tenant.seats
    )
      throw new ConflictException();
    if (b.type === "invite") {
      await tx.user.create({
        data: { tenantId, role: "STAFF", login, hash: await hash(b.password) },
      });
    } else {
      const target = await tx.user.findFirst({
        where: { tenantId, login, role: "STAFF" },
      });
      valid(target);
      await tx.user.update({
        where: { id: target.id },
        data: { enabled: b.type === "enable" },
      });
      if (b.type === "disable")
        await tx.session.deleteMany({ where: { userId: target.id } });
    }
    await audit(tx, u.login, tenantId, String(b.type).toUpperCase(), login);
    return;
  }
  throw new ForbiddenException();
}
