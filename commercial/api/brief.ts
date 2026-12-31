import {
  ForbiddenException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { Tx, audit, valid } from "./db";
import type { User } from "../generated/client";
const model = process.env.KX_LOCAL_MODEL;
export const enabled =
  !!model && /^[a-zA-Z0-9_.:-]+$/.test(model) && !model.includes("cloud");
export async function tasks(tx: Tx, u: User) {
  if (u.role !== "OWNER" || !u.tenantId) throw new ForbiddenException();
  const tenantId = u.tenantId,
    day = new Date(Date.now() + 28800000).toISOString().slice(0, 10);
  return {
    reviews: await tx.alert.count({ where: { tenantId, result: null } }),
    callbacks: await tx.client.count({
      where: { tenantId, followUp: { lte: day } },
    }),
    dueJobs: await tx.job.count({
      where: { tenantId, day: { lte: day }, stage: { lt: 2 } },
    }),
    stock: await tx.product.count({
      where: { tenantId, stock: { lte: tx.product.fields.minimum } },
    }),
    leave: await tx.leave.count({ where: { tenantId, decision: null } }),
  };
}
export async function localBrief(
  counts: Awaited<ReturnType<typeof tasks>>,
  language: string,
  selected = model,
  send: typeof fetch = fetch,
) {
  if (!selected) throw new ServiceUnavailableException();
  const r = await send("http://127.0.0.1:11434/api/generate", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(20000),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: selected,
      stream: false,
      options: { num_predict: 180, temperature: 0.1 },
      prompt:
        "Suggest up to three operational checks in " +
        (language === "ms" ? "Malay" : "English") +
        ". Use only these counts. Do not invent causes or accuse staff. " +
        JSON.stringify(counts),
    }),
  });
  if (!r.ok) throw new ServiceUnavailableException();
  const body = await r.json();
  valid(typeof body.response === "string" && body.response.trim());
  return body.response.slice(0, 1600);
}
export async function consent(tx: Tx, u: User, b: Record<string, unknown>) {
  if (!enabled || u.role !== "OWNER" || b.consent !== true)
    throw new ForbiddenException();
  await audit(
    tx,
    u.login,
    u.tenantId,
    "BRIEF_REQUEST",
    "Operational counts only",
  );
}
