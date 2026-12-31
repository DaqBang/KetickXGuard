import { hkdfSync } from "node:crypto";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { TOTP, Secret } from "otpauth";
import { UnauthorizedException } from "@nestjs/common";
import { audit, digest, valid, matches, Tx, hash } from "./db";
import type { User } from "../generated/client";
const key = Buffer.from(process.env.KX_FACTOR_KEY || "", "hex");
if (
  !/^[a-f0-9]{64}$/i.test(process.env.KX_FACTOR_KEY || "") ||
  key.length !== 32
)
  throw Error("KX_FACTOR_KEY must be 32 random bytes encoded as hex");
function seal(value: string, owner: string) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  cipher.setAAD(Buffer.from(owner));
  const encrypted = Buffer.concat([cipher.update(value), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), encrypted]).toString(
    "base64",
  );
}
function step(owner: string, value: string, token: unknown) {
  const buf = Buffer.from(value, "base64");
  const decipher = createDecipheriv("aes-256-gcm", key, buf.subarray(0, 12));
  decipher.setAAD(Buffer.from(owner));
  decipher.setAuthTag(buf.subarray(12, 28));
  const secret = Buffer.concat([
    decipher.update(buf.subarray(28)),
    decipher.final(),
  ]).toString();
  if (typeof token !== "string" || !/^\d{6}$/.test(token))
    throw new UnauthorizedException();
  const timestamp = Date.now();
  const delta = new TOTP({ secret }).validate({ token, window: 1, timestamp });
  if (delta === null) throw new UnauthorizedException();
  return BigInt(Math.floor(timestamp / 30000) + delta);
}
export async function verify(tx: Tx, u: User, code: unknown) {
  if (!u.factor) return;
  if (typeof code === "string" && u.recovery && digest(code) === u.recovery) {
    const r = await tx.user.updateMany({
      where: { id: u.id, recovery: u.recovery },
      data: {
        recovery: null,
        factor: null,
        lastStep: null,
        pending: null,
        pendingUntil: null,
      },
    });
    if (!r.count) throw new UnauthorizedException();
    await tx.session.deleteMany({ where: { userId: u.id } });
    await audit(tx, u.login, u.tenantId, "MFA_RECOVERY", "");
    u.factor = null;
    return;
  }
  const lastStep = step(u.id, u.factor, code);
  const r = await tx.user.updateMany({
    where: {
      id: u.id,
      factor: u.factor,
      OR: [{ lastStep: null }, { lastStep: { lt: lastStep } }],
    },
    data: { lastStep },
  });
  if (!r.count) throw new UnauthorizedException();
}
export async function security(
  tx: Tx,
  u: User,
  b: Record<string, unknown>,
  sid: string,
) {
  const where = { id: u.id };
  if (b.type === "enroll") {
    valid(!u.factor && (await matches(b.current, u.hash)));
    const secret = new Secret({ size: 20 }).base32;
    await tx.user.update({
      where,
      data: {
        pending: seal(secret, u.id),
        pendingUntil: new Date(Date.now() + 300000),
      },
    });
    return { secret };
  }
  if (b.type === "confirm") {
    valid(
      !u.factor && u.pending && u.pendingUntil && u.pendingUntil > new Date(),
    );
    const lastStep = step(u.id, u.pending, b.code);
    const recovery = randomBytes(16).toString("hex");
    await tx.user.update({
      where,
      data: {
        factor: u.pending,
        pending: null,
        pendingUntil: null,
        lastStep,
        recovery: digest(recovery),
      },
    });
    await tx.session.deleteMany({ where: { userId: u.id, id: { not: sid } } });
    await audit(tx, u.login, u.tenantId, "MFA_ON", "");
    u.factor = u.pending;
    return { recovery };
  }
  valid(b.type === "password" && (await matches(b.current, u.hash)));
  await verify(tx, u, b.code);
  await tx.user.update({
    where,
    data: { hash: await hash(b.next), pending: null, pendingUntil: null },
  });
  await tx.session.deleteMany({ where: { userId: u.id, id: { not: sid } } });
  await audit(tx, u.login, u.tenantId, "PASSWORD_CHANGED", "");
  return {};
}

export function offline(u: User) {
  const scope = digest("outbox:" + u.id + ":" + u.tenantId);
  return {
    scope,
    secret: Buffer.from(
      hkdfSync(
        "sha256",
        key,
        Buffer.from(u.id),
        "ketick:offline:v1:" + scope,
        32,
      ),
    ).toString("base64"),
  };
}
