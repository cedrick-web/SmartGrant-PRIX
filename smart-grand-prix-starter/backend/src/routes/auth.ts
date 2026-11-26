import crypto from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { env } from "../config/env.js";
import { syncUserToMysql } from "../data/prismaSync.js";
import {
  db,
  listUserSessions,
  recordAudit,
  registerPersistentSession,
  revokePersistentSession,
  sanitizeUser,
  saveDb,
} from "../data/store.js";
import type { RoleName } from "../lib/domain.js";
import {
  createSessionToken,
  hashPassword,
  revokeSessionToken,
  SESSION_COOKIE_NAME,
  verifyPassword,
  verifySessionToken,
} from "../lib/security.js";
import { type AuthenticatedRequest, requireAuth } from "../middleware/auth.js";

export const authRouter = Router();

const registerSchema = z.object({
  email: z.string().trim().email().max(191),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
  fullName: z.string().trim().min(2).max(160),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  accountType: z.enum(["MEMBER", "BUSINESS_OWNER"]).default("MEMBER"),
  useCookie: z.boolean().optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email().max(191),
  password: z.string().min(1).max(128),
  useCookie: z.boolean().optional(),
});

const claimAdminSchema = z.object({
  email: z.string().trim().email().max(191),
  fullName: z.string().trim().min(2).max(160),
  password: z.string().min(8, "Admin passcode must be at least 8 characters").max(128),
  useCookie: z.boolean().optional(),
});

function verifyEnvAdminPasscode(candidate: string): boolean {
  if (!env.ADMIN_PASSCODE) return false;
  const a = Buffer.from(candidate, "utf8");
  const b = Buffer.from(env.ADMIN_PASSCODE, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function issuePersistedSession(input: {
  req: AuthenticatedRequest;
  res: import("express").Response;
  userId: string;
  email: string;
  useCookie?: boolean;
}): { token: string; authMode: "bearer" | "cookie" } {
  const token = createSessionToken(input.userId, input.email);
  const payload = verifySessionToken(token);
  const wantCookie = Boolean(input.useCookie || env.SESSION_COOKIE_MODE === "cookie");
  const authMode = wantCookie ? "cookie" : "bearer";

  if (payload) {
    registerPersistentSession({
      jti: payload.jti,
      userId: input.userId,
      email: input.email,
      expUnixSeconds: payload.exp,
      authMode,
      userAgent: input.req.header("user-agent") ?? null,
    });
  }

  if (wantCookie) {
    input.res.setHeader(
      "Set-Cookie",
      `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=43200; HttpOnly; Secure; SameSite=None; Partitioned`,
    );
  }

  return { token, authMode };
}

authRouter.get("/bootstrap-status", (_req, res) => {
  res.json({
    adminClaimed: db.adminClaim.claimed,
    envPasscodeConfigured: Boolean(env.ADMIN_PASSCODE),
    sessionCookieMode: env.SESSION_COOKIE_MODE,
  });
});

authRouter.post("/claim-admin", (req: AuthenticatedRequest, res) => {
  const parsed = claimAdminSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid admin setup data" });
    return;
  }

  const { email, fullName, password, useCookie } = parsed.data;
  const normalizedEmail = email.toLowerCase();

  if (env.ADMIN_PASSCODE) {
    if (!verifyEnvAdminPasscode(password)) {
      res.status(403).json({ error: "Provided passcode does not match configured ADMIN_PASSCODE" });
      return;
    }
  } else if (db.adminClaim.claimed) {
    res.status(409).json({
      error: "Admin console has already been claimed. Please sign in with your administrator credentials.",
    });
    return;
  }

  const now = new Date().toISOString();
  let user = db.users.find((u) => u.email.toLowerCase() === normalizedEmail);
  if (user) {
    user.passwordHash = hashPassword(password);
    user.fullName = fullName;
    user.status = "ACTIVE";
    if (!user.roles.includes("ADMIN")) user.roles.push("ADMIN");
    if (!user.roles.includes("ISSUER")) user.roles.push("ISSUER");
    user.updatedAt = now;
  } else {
    user = {
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      email: normalizedEmail,
      passwordHash: hashPassword(password),
      fullName,
      phone: null,
      status: "ACTIVE",
      roles: ["ADMIN", "ISSUER", "MEMBER"],
      createdAt: now,
      updatedAt: now,
    };
    db.users.push(user);
  }

  db.adminClaim = {
    claimed: true,
    claimedByUserId: user.id,
    claimedAt: now,
  };
  saveDb();
  void syncUserToMysql(user);

  recordAudit({
    actorId: user.id,
    actorEmail: user.email,
    action: "ADMIN_CONSOLE_CLAIMED",
    entityType: "User",
    entityId: user.id,
    metadata: { viaEnvPasscode: Boolean(env.ADMIN_PASSCODE) },
  });

  const { token, authMode } = issuePersistedSession({
    req,
    res,
    userId: user.id,
    email: user.email,
    useCookie,
  });
  res.status(201).json({ token, authMode, user: sanitizeUser(user) });
});

authRouter.post("/register", (req: AuthenticatedRequest, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid registration payload" });
    return;
  }

  const { email, password, fullName, phone, accountType, useCookie } = parsed.data;
  const normalizedEmail = email.toLowerCase();

  if (db.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
    res.status(409).json({ error: "An account with this email already exists" });
    return;
  }

  const now = new Date().toISOString();
  const roles: RoleName[] =
    accountType === "BUSINESS_OWNER" ? ["MEMBER", "BUSINESS_OWNER"] : ["MEMBER"];

  const user = {
    id: `usr-${crypto.randomUUID().slice(0, 8)}`,
    email: normalizedEmail,
    passwordHash: hashPassword(password),
    fullName,
    phone: phone ? phone : null,
    status: "ACTIVE" as const,
    roles,
    createdAt: now,
    updatedAt: now,
  };

  db.users.push(user);
  db.profiles.push({
    id: `prof-${crypto.randomUUID().slice(0, 8)}`,
    userId: user.id,
    fullName,
    headline: accountType === "BUSINESS_OWNER" ? "Motorsport Business Representative" : "Motorsport Community Member",
    biography: null,
    skills: null,
    district: "Gasabo",
    createdAt: now,
    updatedAt: now,
  });
  saveDb();
  void syncUserToMysql(user);

  recordAudit({
    actorId: user.id,
    actorEmail: user.email,
    action: "USER_REGISTERED",
    entityType: "User",
    entityId: user.id,
    metadata: { roles },
  });

  const { token, authMode } = issuePersistedSession({
    req,
    res,
    userId: user.id,
    email: user.email,
    useCookie,
  });
  res.status(201).json({ token, authMode, user: sanitizeUser(user) });
});

authRouter.post("/login", (req: AuthenticatedRequest, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Valid email and password are required" });
    return;
  }

  const normalizedEmail = parsed.data.email.toLowerCase();
  const user = db.users.find((u) => u.email.toLowerCase() === normalizedEmail);

  if (!user) {
    res.status(401).json({ error: "Invalid email or password" });
    return;
  }
  if (user.status !== "ACTIVE") {
    res.status(403).json({ error: "Account is suspended or inactive" });
    return;
  }

  const isAdminWithEnvPasscode =
    user.roles.includes("ADMIN") && env.ADMIN_PASSCODE && verifyEnvAdminPasscode(parsed.data.password);
  const passwordMatches = verifyPassword(parsed.data.password, user.passwordHash);

  if (!passwordMatches && !isAdminWithEnvPasscode) {
    res.status(401).json({ error: "Invalid email or password" });
    return;
  }

  recordAudit({
    actorId: user.id,
    actorEmail: user.email,
    action: "USER_LOGGED_IN",
    entityType: "User",
    entityId: user.id,
    metadata: null,
  });

  const { token, authMode } = issuePersistedSession({
    req,
    res,
    userId: user.id,
    email: user.email,
    useCookie: parsed.data.useCookie,
  });
  res.json({ token, authMode, user: sanitizeUser(user) });
});

authRouter.post("/logout", requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.authTokenJti) {
    revokeSessionToken(req.authTokenJti);
    revokePersistentSession(req.authTokenJti, req.authUser?.id);
  }
  res.setHeader(
    "Set-Cookie",
    `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`,
  );
  res.json({ ok: true });
});

authRouter.get("/sessions", requireAuth, (req: AuthenticatedRequest, res) => {
  const sessions = listUserSessions(req.authUser!.id).map((s) => ({
    ...s,
    isCurrent: s.jti === req.authTokenJti,
  }));
  res.json({ sessions });
});

authRouter.delete("/sessions/:jti", requireAuth, (req: AuthenticatedRequest, res) => {
  const targetJti = String(req.params.jti ?? "");
  const updated = revokePersistentSession(targetJti, req.authUser!.id);
  if (!updated) {
    res.status(404).json({ error: "Session record not found" });
    return;
  }
  revokeSessionToken(targetJti);
  recordAudit({
    actorId: req.authUser!.id,
    actorEmail: req.authUser!.email,
    action: "SESSION_REVOKED",
    entityType: "Session",
    entityId: targetJti,
    metadata: null,
  });
  res.json({ ok: true, session: updated });
});

authRouter.get("/me", requireAuth, (req: AuthenticatedRequest, res) => {
  const profile = db.profiles.find((p) => p.userId === req.authUser!.id) ?? null;
  res.json({
    user: req.authUser,
    profile,
    currentSessionJti: req.authTokenJti ?? null,
  });
});
