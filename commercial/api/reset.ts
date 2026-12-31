import { audit, db, hash, username, valid } from "./db";

// Operator only. Preserve the enrolled factor and invalidate all sessions.
export async function reset(
  login: string,
  scope: string,
  ticket: string,
  password: string | undefined,
) {
  const name = username(login);
  valid(typeof ticket === "string" && /^[a-zA-Z0-9_-]{4,64}$/.test(ticket));
  const encrypted = await hash(password);
  await db.$transaction(
    async (tx) => {
      const u = await tx.user.findUniqueOrThrow({ where: { login: name } });
      valid(scope === (u.tenantId ?? "PLATFORM"));
      await tx.user.update({
        where: { id: u.id },
        data: { hash: encrypted, pending: null, pendingUntil: null },
      });
      await tx.session.deleteMany({ where: { userId: u.id } });
      await audit(
        tx,
        "SYSTEM",
        u.tenantId,
        "OPERATOR_RESET",
        name + " / " + ticket,
      );
    },
    { isolationLevel: "Serializable" },
  );
}
