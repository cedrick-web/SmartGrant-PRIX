import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { SessionRecord } from "../lib/domain.js";
import { syncAuditToMysql } from "./prismaSync.js";
import {
  createSeedDatabase,
  type AuditLogRecord,
  type DatabaseState,
  type UserRecord,
} from "./seed.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dataDir = path.resolve(__dirname, "../../data");
const dbFilePath = path.join(dataDir, "db.json");

function normalizeLoadedState(parsed: Partial<DatabaseState>): DatabaseState {
  const seed = createSeedDatabase();
  return {
    ...seed,
    ...parsed,
    sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
    businessDocuments: Array.isArray(parsed.businessDocuments) ? parsed.businessDocuments : [],
  };
}

function loadStore(): DatabaseState {
  try {
    if (fs.existsSync(dbFilePath)) {
      const raw = fs.readFileSync(dbFilePath, "utf8");
      const parsed = JSON.parse(raw) as Partial<DatabaseState>;
      if (parsed && Array.isArray(parsed.businesses) && Array.isArray(parsed.articles)) {
        return normalizeLoadedState(parsed);
      }
    }
  } catch (err) {
    console.warn("[Store] Failed to load existing db.json, initializing fresh seed store:", err);
  }
  const seeded = createSeedDatabase();
  persistStore(seeded);
  return seeded;
}

function persistStore(state: DatabaseState): void {
  try {
    fs.mkdirSync(dataDir, { recursive: true });
    const tmpPath = `${dbFilePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), "utf8");
    fs.renameSync(tmpPath, dbFilePath);
  } catch (err) {
    console.warn("[Store] Unable to persist db.json:", err);
  }
}

export const db: DatabaseState = loadStore();

export function saveDb(): void {
  persistStore(db);
}

export function registerPersistentSession(input: {
  jti: string;
  userId: string;
  email: string;
  expUnixSeconds: number;
  authMode?: "bearer" | "cookie";
  userAgent?: string | null;
}): SessionRecord {
  const nowMs = Date.now();
  // Prune stale sessions older than 24h past expiry
  db.sessions = db.sessions.filter(
    (s) => new Date(s.expiresAt).getTime() + 86_400_000 > nowMs,
  );
  const record: SessionRecord = {
    jti: input.jti,
    userId: input.userId,
    email: input.email,
    authMode: input.authMode ?? "bearer",
    userAgent: input.userAgent ? input.userAgent.slice(0, 180) : null,
    createdAt: new Date(nowMs).toISOString(),
    expiresAt: new Date(input.expUnixSeconds * 1000).toISOString(),
    revokedAt: null,
  };
  db.sessions.unshift(record);
  if (db.sessions.length > 200) {
    db.sessions.length = 200;
  }
  saveDb();
  return record;
}

export function isPersistentSessionRevoked(jti: string): boolean {
  const found = db.sessions.find((s) => s.jti === jti);
  if (!found) return false;
  if (found.revokedAt) return true;
  if (new Date(found.expiresAt).getTime() < Date.now()) return true;
  return false;
}

export function revokePersistentSession(jti: string, userId?: string): SessionRecord | null {
  const found = db.sessions.find((s) => s.jti === jti && (!userId || s.userId === userId));
  if (!found) return null;
  if (!found.revokedAt) {
    found.revokedAt = new Date().toISOString();
    saveDb();
  }
  return found;
}

export function listUserSessions(userId: string): SessionRecord[] {
  const now = Date.now();
  return db.sessions
    .filter((s) => s.userId === userId && new Date(s.expiresAt).getTime() > now)
    .slice(0, 20);
}

export interface PublicUser {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  status: UserRecord["status"];
  roles: UserRecord["roles"];
  createdAt: string;
}

export function sanitizeUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    phone: user.phone,
    status: user.status,
    roles: user.roles,
    createdAt: user.createdAt,
  };
}

export function recordAudit(input: {
  actorId?: string | null;
  actorEmail?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Record<string, unknown> | null;
}): AuditLogRecord {
  const entry: AuditLogRecord = {
    id: `aud-${crypto.randomUUID().slice(0, 8)}`,
    actorId: input.actorId ?? null,
    actorEmail: input.actorEmail ?? null,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    metadata: input.metadata ?? null,
    createdAt: new Date().toISOString(),
  };
  db.auditLogs.unshift(entry);
  if (db.auditLogs.length > 250) {
    db.auditLogs.length = 250;
  }
  saveDb();
  void syncAuditToMysql(entry);
  return entry;
}
