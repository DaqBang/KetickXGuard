import { db, hash, username, audit } from "./db";
async function main() {
  const login = username(process.argv[2]),
    encrypted = await hash(process.env.KX_PASSWORD);
  await db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('LOCK TABLE "User" IN EXCLUSIVE MODE');
    if (await tx.user.count({ where: { role: "PLATFORM" } }))
      throw Error("Platform already provisioned");
    await tx.user.create({
      data: { login, hash: encrypted, role: "PLATFORM" },
    });
    await audit(tx, login, null, "BOOTSTRAP", "PLATFORM");
  });
}
main().finally(() => db.$disconnect());
