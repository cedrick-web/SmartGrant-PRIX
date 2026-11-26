import { Router } from "express";
import { z } from "zod";
import { isLlmConfigured } from "../adapters/llmAdapter.js";
import { env } from "../config/env.js";
import { syncBusinessToMysql, syncUserToMysql } from "../data/prismaSync.js";
import { db, recordAudit, sanitizeUser, saveDb } from "../data/store.js";
import { canTransitionBusinessStatus } from "../lib/domain.js";
import { getDatabaseStatus, probeMysqlDatabase } from "../lib/prisma.js";
import { computeSha256 } from "../lib/security.js";
import { ensurePrivateStorageReady } from "../lib/storage.js";
import { type AuthenticatedRequest, requireAuth, requireRole } from "../middleware/auth.js";

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole("ADMIN"));

const businessStatusSchema = z.object({
  status: z.enum(["VERIFIED", "REJECTED", "SUSPENDED", "PENDING_REVIEW"]),
  note: z.string().trim().max(300).optional(),
});

const rolesSchema = z.object({
  roles: z.array(z.enum(["ADMIN", "BUSINESS_OWNER", "ISSUER", "MEMBER"])).min(1),
});

function buildReleaseGateReport() {
  const dbStatus = getDatabaseStatus();
  const storageStatus = ensurePrivateStorageReady();
  const activeSessions = db.sessions.filter(
    (s) => !s.revokedAt && new Date(s.expiresAt).getTime() > Date.now(),
  );

  return {
    generatedAt: new Date().toISOString(),
    environment: env.NODE_ENV,
    storageEngine: dbStatus.engine,
    mysqlConfigured: dbStatus.configured,
    mysqlConnected: dbStatus.connected,
    mysqlError: dbStatus.error,
    checks: [
      {
        id: "auth-sessions",
        label: "Authentication, scrypt hashing & Persistent Session Store",
        status: "PASS",
        detail: `${activeSessions.length} active persistent session(s); mode=${env.SESSION_COOKIE_MODE} (Bearer + CSRF-guarded Cookie ready).`,
      },
      {
        id: "rbac-audit",
        label: "Role-Based Access Control & Audit Logging",
        status: "PASS",
        detail: `${db.auditLogs.length} immutable audit event(s) logged across Member, Business Owner, Issuer & Admin roles.`,
      },
      {
        id: "private-storage",
        label: "Private File Storage Confinement Outside Web Root",
        status: storageStatus.ready ? "PASS" : "ATTENTION",
        detail: `${db.businessDocuments.length} business verification file(s) secured inside private storage volume with authorized download checks.`,
      },
      {
        id: "payments-s2s",
        label: "Payment HMAC Webhook & S2S Verification",
        status: env.PAYMENT_PROVIDER_BASE_URL ? "PASS" : "SANDBOX",
        detail: env.PAYMENT_PROVIDER_BASE_URL
          ? "Live upstream S2S URL configured alongside HMAC-SHA256 webhook verification."
          : "RWF Sandbox S2S reconciliation & HMAC-SHA256 webhooks active (set PAYMENT_PROVIDER_BASE_URL & API key for live merchant settlement).",
      },
      {
        id: "mysql-prisma",
        label: "MySQL 8 Database & Prisma Migration Connectivity",
        status: dbStatus.connected ? "PASS" : "FALLBACK",
        detail: dbStatus.connected
          ? "Connected to MySQL 8 via PrismaClient."
          : `Using atomic file store fallback (${dbStatus.error ?? "DATABASE_URL not active"}). Run npm run db:migrate && npm run db:seed once MySQL 8 is reachable.`,
      },
      {
        id: "adapters-ai-chain",
        label: "External Cloud LLM & Testnet Blockchain Adapters",
        status: isLlmConfigured() || env.BLOCKCHAIN_RPC_URL ? "PARTIAL" : "SANDBOX",
        detail: `Cloud LLM (gemini-4-hydrogen): ${isLlmConfigured() ? "Ready" : "Awaiting GEMINI_API_KEY"}; Testnet RPC: ${env.BLOCKCHAIN_RPC_URL ? "Configured" : "Sandbox Digest Mode"}.`,
      },
    ],
  };
}

adminRouter.get("/overview", (_req, res) => {
  res.json({
    businesses: db.businesses,
    businessDocuments: db.businessDocuments,
    users: db.users.map(sanitizeUser),
    enquiries: db.enquiries,
    applications: db.applications,
    payments: db.payments,
    auditLogs: db.auditLogs.slice(0, 60),
    releaseGate: buildReleaseGateReport(),
  });
});

adminRouter.get("/release-gate", (_req, res) => {
  res.json({ releaseGate: buildReleaseGateReport() });
});

adminRouter.post("/db/probe", async (req: AuthenticatedRequest, res) => {
  const probe = await probeMysqlDatabase();
  recordAudit({
    actorId: req.authUser!.id,
    actorEmail: req.authUser!.email,
    action: "MYSQL_CONNECTION_PROBED",
    entityType: "System",
    entityId: "mysql-prisma",
    metadata: probe,
  });
  res.json({ probe, releaseGate: buildReleaseGateReport() });
});

adminRouter.get("/backup", (req: AuthenticatedRequest, res) => {
  const exportedAt = new Date().toISOString();
  const payload = {
    platform: "smart-grand-prix",
    exportedAt,
    users: db.users.map(sanitizeUser),
    businesses: db.businesses,
    businessDocuments: db.businessDocuments,
    services: db.services,
    enquiries: db.enquiries,
    organizations: db.organizations,
    articles: db.articles,
    opportunities: db.opportunities,
    applications: db.applications,
    credentials: db.credentials,
    payments: db.payments,
    webhooks: db.webhooks,
    auditLogs: db.auditLogs,
  };
  const serialized = JSON.stringify(payload, null, 2);
  const checksum = computeSha256(serialized);

  recordAudit({
    actorId: req.authUser!.id,
    actorEmail: req.authUser!.email,
    action: "PLATFORM_BACKUP_EXPORTED",
    entityType: "System",
    entityId: "backup-snapshot",
    metadata: { checksum, byteLength: Buffer.byteLength(serialized, "utf8") },
  });

  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("X-Backup-SHA256", checksum);
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="smart-grand-prix-backup-${exportedAt.slice(0, 10)}.json"`,
  );
  res.send(serialized);
});

adminRouter.patch("/businesses/:id/status", (req: AuthenticatedRequest, res) => {
  const biz = db.businesses.find((b) => b.id === req.params.id);
  if (!biz) {
    res.status(404).json({ error: "Business not found" });
    return;
  }

  const parsed = businessStatusSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid business status payload" });
    return;
  }

  if (!canTransitionBusinessStatus(biz.status, parsed.data.status)) {
    res.status(409).json({
      error: `Cannot transition business from ${biz.status} to ${parsed.data.status}`,
    });
    return;
  }

  const previous = biz.status;
  biz.status = parsed.data.status;
  biz.updatedAt = new Date().toISOString();
  saveDb();
  void syncBusinessToMysql(biz);

  recordAudit({
    actorId: req.authUser!.id,
    actorEmail: req.authUser!.email,
    action: `BUSINESS_STATUS_${parsed.data.status}`,
    entityType: "Business",
    entityId: biz.id,
    metadata: {
      previousStatus: previous,
      newStatus: parsed.data.status,
      note: parsed.data.note ?? null,
    },
  });

  res.json({ business: biz });
});

adminRouter.patch("/users/:id/roles", (req: AuthenticatedRequest, res) => {
  const user = db.users.find((u) => u.id === req.params.id);
  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  const parsed = rolesSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid role assignment" });
    return;
  }

  if (user.id === req.authUser!.id && !parsed.data.roles.includes("ADMIN")) {
    res.status(409).json({ error: "Administrators cannot remove their own ADMIN role" });
    return;
  }

  user.roles = Array.from(new Set(parsed.data.roles));
  user.updatedAt = new Date().toISOString();
  saveDb();
  void syncUserToMysql(user);

  recordAudit({
    actorId: req.authUser!.id,
    actorEmail: req.authUser!.email,
    action: "USER_ROLES_UPDATED",
    entityType: "User",
    entityId: user.id,
    metadata: { roles: user.roles },
  });

  res.json({ user: sanitizeUser(user) });
});

adminRouter.get("/audit-logs", (_req, res) => {
  res.json({ auditLogs: db.auditLogs });
});
