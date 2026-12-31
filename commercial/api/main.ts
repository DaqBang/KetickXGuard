import { enabled, tasks, consent, localBrief } from "./brief";
import { branches, createBranch, checkParent } from "./branches";
import { hr, hrTypes, hrView } from "./hr";
import { balances, books, post } from "./books";
import { offline } from "./factor";
import { summary, approve } from "./owner";
import { alerts, evaluate, review } from "./guardian";
import { jobTypes, jobsView, job } from "./jobs";
import { crm, portal } from "./crm";
import { docs, docView, documents } from "./documents";
import { stock, stockTypes } from "./stock";
import { retail, retailTypes, retailView } from "./retail";
import { security, verify } from "./factor";
import { manage } from "./licensing";
import "reflect-metadata";
import {
  Controller,
  Get,
  Module,
  Post,
  Req,
  Res,
  Body,
  UnauthorizedException,
  ForbiddenException,
  HttpException,
  ConflictException,
} from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { Request, Response } from "express";
import { db, audit, random, digest, matches, username, valid, Tx } from "./db";
import type { User, Tenant } from "../generated/client";
const origin = process.env.ORIGIN || "http://127.0.0.1:3000";
if (!/^https:\/\/[^/]+$/.test(origin) && origin !== "http://127.0.0.1:3000")
  throw Error("Set ORIGIN");
const cookie = {
  httpOnly: true,
  secure: origin.startsWith("https:"),
  sameSite: "strict" as const,
  path: "/",
};
const attempts = new Map<string, { until: number; count: number }>();
let running = 0;
type Actor = User & { tenant: (Tenant & { parent?: Tenant | null }) | null };
function rate(login: string) {
  const now = Date.now();
  for (const [name, c] of attempts) if (c.until <= now) attempts.delete(name);
  const attempt = attempts.get(login) || { count: 0, until: now + 300000 };
  if (++attempt.count > 8 || running >= 3 || attempts.size > 2000)
    throw new HttpException("Retry later", 429);
  attempts.set(login, attempt);
}
function active(u: Actor) {
  checkParent(u.tenant);
  if (!u.enabled) throw new UnauthorizedException();
  if (
    u.role !== "PLATFORM" &&
    (!u.tenant ||
      u.tenant.status === "SUSPENDED" ||
      u.tenant.expiresAt <= new Date())
  )
    throw new ForbiddenException();
}
async function view(
  tx: Tx,
  u: Actor,
  sid: string,
): Promise<
  Record<string, unknown> & { tasks?: Awaited<ReturnType<typeof tasks>> }
> {
  const base = {
    offline: u.tenantId ? offline(u) : undefined,
    ...(await branches(tx, u)),
    tasks: u.role === "OWNER" ? await tasks(tx, u) : undefined,
    ai: enabled && u.role === "OWNER",
    ...(await retailView(tx, u)),
    ...(await hrView(tx, u)),
    ...(await balances(tx, u)),
    ...(await summary(tx, u)),
    ...(await alerts(tx, u)),
    ...(await jobsView(tx, u)),
    ...(await docView(tx, u)),
    mfa: !!u.factor,
    role: u.role,
    login: u.login,
    company: u.tenant?.name,
    expires: u.tenant?.expiresAt,
    seats: u.tenant?.seats,
    sessions: (
      await tx.session.findMany({
        where: { userId: u.id, expiresAt: { gt: new Date() } },
        orderBy: { createdAt: "desc" },
      })
    ).map((s) => ({
      ref: digest(s.id),
      current: s.id === sid,
      created: s.createdAt,
    })),
  };
  if (u.role === "PLATFORM")
    return {
      ...base,
      companies: await tx.tenant.findMany({
        orderBy: { createdAt: "desc" },
        include: {
          _count: { select: { users: { where: { enabled: true } } } },
        },
      }),
    };
  if (u.role === "STAFF") return base;
  const tenantId = u.tenantId!;
  return {
    ...base,
    users: await tx.user.findMany({
      where: { tenantId },
      select: { login: true, role: true, enabled: true },
      orderBy: { login: "asc" },
    }),
    events: await tx.audit.findMany({
      where: { tenantId },
      orderBy: { createdAt: "desc" },
      take: 60,
      select: { actor: true, action: true, detail: true, createdAt: true },
    }),
  };
}
@Controller("api")
class Access {
  @Get("ready")
  async readiness() {
    try {
      await db.tenant.findFirst({ select: { id: true } });
      return { ready: true };
    } catch {
      throw new HttpException("Database unavailable", 503);
    }
  }
  @Post("workspace")
  async workspace(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body() b: Record<string, unknown>,
  ): Promise<object> {
    res.setHeader("Cache-Control", "no-store");
    if (req.headers.origin !== origin || !req.is("application/json"))
      throw new ForbiddenException();
    valid(b && typeof b.type === "string" && !Array.isArray(b));
    if (Buffer.byteLength(JSON.stringify(b)) > 65536)
      throw new HttpException("Request too large", 413);
    if (b.type === "portal") return portal(b.token);
    const sid = digest(
      req.headers.cookie?.match(/(?:^|; )kx_session=([a-f0-9]{64})/)?.[1] || "",
    );
    if (b.type === "logout") {
      await db.session.deleteMany({ where: { id: sid } });
      res.clearCookie("kx_session", cookie);
      return { ok: true };
    }
    if (b.type === "login") {
      const login = username(b.login);
      rate(login);
      running++;
      try {
        const u = await db.user.findUnique({
          where: { login },
          include: { tenant: { include: { parent: true } } },
        });
        if (!(await matches(b.password, u?.hash)) || !u)
          throw new UnauthorizedException();
        active(u);
        const token = random(),
          id = digest(token),
          now = Date.now();
        const data = await db.$transaction(async (tx) => {
          const current = await tx.user.findUniqueOrThrow({
            where: { id: u.id },
            include: { tenant: { include: { parent: true } } },
          });
          active(current);
          if (current.hash !== u.hash) throw new UnauthorizedException();
          await verify(tx, current, b.code);
          await tx.session.deleteMany({
            where: { OR: [{ id: sid }, { expiresAt: { lte: new Date() } }] },
          });
          await tx.session.create({
            data: { id, userId: u.id, expiresAt: new Date(now + 28800000) },
          });
          await audit(tx, login, u.tenantId, "LOGIN", "");
          return view(tx, current, id);
        });
        res.cookie("kx_session", token, { ...cookie, maxAge: 28800000 });
        attempts.delete(login);
        return data;
      } finally {
        running--;
      }
    }
    try {
      const result = await db.$transaction(
        async (tx) => {
          const session = await tx.session.findUnique({
            where: { id: sid },
            include: {
              user: { include: { tenant: { include: { parent: true } } } },
            },
          });
          if (!session || session.expiresAt <= new Date())
            throw new UnauthorizedException();
          const u = session.user;
          active(u);
          if (b.type !== "read" && b.actor !== u.login)
            throw new ConflictException();
          if (["enroll", "confirm", "password"].includes(String(b.type))) {
            rate("security:" + u.id);
            const result = await security(tx, u, b, sid);
            return { ...(await view(tx, u, sid)), ...result };
          }
          if (["share", "unshare", "follow"].includes(String(b.type))) {
            const output = await crm(tx, u, b);
            return { ...(await view(tx, u, sid)), ...output };
          }
          if (b.type === "brief") {
            await consent(tx, u, b);
            rate("brief:" + u.id);
          } else if (b.type === "revoke") {
            const sessions = await tx.session.findMany({
              where: { userId: u.id },
            });
            const target = sessions.find(
              (s) => s.id !== sid && digest(s.id) === b.ref,
            );
            valid(target);
            await tx.session.delete({ where: { id: target.id } });
            await audit(tx, u.login, u.tenantId, "REVOKE", "");
          } else if (retailTypes.includes(String(b.type)))
            await retail(tx, u, b);
          else if (stockTypes.includes(String(b.type))) await stock(tx, u, b);
          else if (hrTypes.includes(String(b.type))) await hr(tx, u, b);
          else if (b.type === "branch") await createBranch(tx, u, b);
          else if (b.type === "review") await review(tx, u, b);
          else if (b.type === "journal" || b.type === "seal")
            await books(tx, u, b);
          else if (b.type === "approve") await approve(tx, u, b);
          else if (jobTypes.includes(String(b.type))) await job(tx, u, b);
          else if (docs.includes(String(b.type))) await documents(tx, u, b);
          else if (b.type !== "read") await manage(tx, u, b);
          await evaluate(tx, u, b);
          await post(tx, u, b);
          return view(tx, u, sid);
        },
        { isolationLevel: "Serializable" },
      );
      if (b.type === "brief" && result.tasks)
        return {
          ...result,
          brief: await localBrief(result.tasks, String(b.language)),
        };
      return result;
    } catch (e) {
      if (e instanceof HttpException) throw e;
      const code =
        e && typeof e === "object" && "code" in e ? String(e.code) : "";
      if (["P2002", "P2025", "P2034", "P2003", "P2004"].includes(code))
        throw new ConflictException();
      console.error(
        "Workspace transaction failed",
        /^P[0-9]{4}$/.test(code) ? code : "internal",
      );
      throw new HttpException("Workspace unavailable", 503);
    }
  }
}
@Module({ controllers: [Access] })
class App {
  async onApplicationShutdown() {
    await db.$disconnect();
  }
}
async function start() {
  const server = await NestFactory.create(App, { logger: ["error"] });
  server.enableShutdownHooks(["SIGTERM", "SIGINT"]);
  server.getHttpAdapter().getInstance().disable("x-powered-by");
  await server.listen(4010, "127.0.0.1");
}
start();
