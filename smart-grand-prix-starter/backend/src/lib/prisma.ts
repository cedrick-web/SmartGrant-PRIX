import { PrismaClient } from "@prisma/client";
import { env } from "../config/env.js";

let prismaClient: PrismaClient | null = null;
let mysqlConnected = false;
let lastProbeError: string | null = null;
let lastProbeAt: string | null = null;

function createFallbackProxy(): PrismaClient {
  const noOp = {
    findMany: async () => [],
    findFirst: async () => null,
    findUnique: async () => null,
    count: async () => 0,
    create: async (d: { data?: unknown }) => d?.data ?? {},
    upsert: async (d: { create?: unknown }) => d?.create ?? {},
    update: async (d: { data?: unknown }) => d?.data ?? {},
    delete: async () => ({}),
    $queryRaw: async () => [],
  };
  return new Proxy({} as PrismaClient, {
    get: (_target, prop) => {
      if (prop === "$queryRaw") return noOp.$queryRaw;
      if (prop === "$disconnect") return async () => {};
      return noOp;
    },
  });
}

if (env.DATABASE_URL && env.DATABASE_URL.startsWith("mysql://")) {
  try {
    prismaClient = new PrismaClient();
  } catch (err) {
    lastProbeError = err instanceof Error ? err.message : "Failed to construct PrismaClient";
    prismaClient = null;
  }
}

export const prisma: PrismaClient = prismaClient ?? createFallbackProxy();

export async function probeMysqlDatabase(): Promise<{
  configured: boolean;
  connected: boolean;
  error: string | null;
  probedAt: string;
}> {
  const probedAt = new Date().toISOString();
  lastProbeAt = probedAt;

  if (!env.DATABASE_URL || !prismaClient) {
    mysqlConnected = false;
    lastProbeError = env.DATABASE_URL
      ? "PrismaClient failed to initialize"
      : "DATABASE_URL not configured (running atomic file persistence)";
    return {
      configured: Boolean(env.DATABASE_URL),
      connected: false,
      error: lastProbeError,
      probedAt,
    };
  }

  try {
    await prismaClient.$queryRaw`SELECT 1`;
    mysqlConnected = true;
    lastProbeError = null;
  } catch (err) {
    mysqlConnected = false;
    lastProbeError = err instanceof Error ? err.message : "MySQL connection probe failed";
  }

  return {
    configured: true,
    connected: mysqlConnected,
    error: lastProbeError,
    probedAt,
  };
}

export function getDatabaseStatus(): {
  configured: boolean;
  connected: boolean;
  engine: "mysql-prisma" | "file-store";
  error: string | null;
  lastProbeAt: string | null;
} {
  return {
    configured: Boolean(env.DATABASE_URL),
    connected: mysqlConnected,
    engine: mysqlConnected ? "mysql-prisma" : "file-store",
    error: lastProbeError,
    lastProbeAt,
  };
}

// Non-blocking startup probe when MySQL DATABASE_URL is supplied
if (env.DATABASE_URL && env.DATABASE_URL.startsWith("mysql://")) {
  void probeMysqlDatabase();
}
