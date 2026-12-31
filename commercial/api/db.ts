import { PrismaClient, Prisma } from "../generated/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { randomBytes, scrypt, timingSafeEqual, createHash } from "node:crypto";
import { BadRequestException } from "@nestjs/common";
if (!process.env.DATABASE_URL) throw Error("DATABASE_URL required");
export const db = new PrismaClient({
  adapter: new PrismaPg({
    connectionString: process.env.DATABASE_URL,
    max: 8,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 30000,
  }),
});
export type Tx = Prisma.TransactionClient;
export const digest = (v: string) =>
  createHash("sha256").update(v).digest("hex");
export const random = () => randomBytes(32).toString("hex");
export function valid(value: unknown): asserts value {
  if (!value) throw new BadRequestException();
}
export function username(v: unknown) {
  valid(typeof v === "string" && /^[a-zA-Z0-9_.@-]{3,90}$/.test(v));
  return v.toLowerCase();
}
function derive(value: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) =>
    scrypt(
      value,
      salt,
      64,
      { N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024 },
      (err, key) => (err ? reject(err) : resolve(key)),
    ),
  );
}
export async function hash(value: unknown) {
  valid(typeof value === "string" && value.length >= 12 && value.length <= 128);
  const salt = random();
  return salt + "." + (await derive(value, salt)).toString("hex");
}
export async function matches(value: unknown, stored?: string) {
  valid(typeof value === "string" && value.length <= 128);
  const [salt, key] = (stored || random() + "." + "0".repeat(128)).split(".");
  return (
    timingSafeEqual(await derive(value, salt), Buffer.from(key, "hex")) &&
    !!stored
  );
}
export async function audit(
  tx: Tx,
  actor: string,
  tenantId: string | null,
  action: string,
  detail: string,
) {
  await tx.audit.create({ data: { actor, tenantId, action, detail } });
}
