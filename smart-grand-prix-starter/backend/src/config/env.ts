import "dotenv/config";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const defaultPrivateStorageDir = path.resolve(__dirname, "../../private_storage");

const runtimeSessionFallback = crypto.randomBytes(32).toString("hex");
const runtimeWebhookFallback = crypto.randomBytes(32).toString("hex");

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  FRONTEND_ORIGIN: z.string().url().default("http://localhost:3000"),
  DATABASE_URL: z.string().default(""),
  SESSION_SECRET: z
    .string()
    .min(32, "SESSION_SECRET must contain at least 32 characters")
    .default(runtimeSessionFallback),
  SESSION_COOKIE_MODE: z.enum(["bearer", "cookie"]).default("bearer"),
  ADMIN_PASSCODE: z.string().optional().default(""),
  PAYMENT_WEBHOOK_SECRET: z
    .string()
    .min(16)
    .default(runtimeWebhookFallback),
  PAYMENT_PROVIDER_BASE_URL: z.string().optional().default(""),
  PAYMENT_PROVIDER_API_KEY: z.string().optional().default(""),
  BLOCKCHAIN_RPC_URL: z.string().optional().default(""),
  CREDENTIAL_CONTRACT_ADDRESS: z.string().optional().default(""),
  PRIVATE_STORAGE_DIR: z.string().default(defaultPrivateStorageDir),
});

export const env = envSchema.parse({
  NODE_ENV: process.env.NODE_ENV || undefined,
  PORT: process.env.PORT || undefined,
  FRONTEND_ORIGIN: process.env.FRONTEND_ORIGIN || undefined,
  DATABASE_URL: process.env.DATABASE_URL || undefined,
  SESSION_SECRET:
    process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 32
      ? process.env.SESSION_SECRET
      : undefined,
  SESSION_COOKIE_MODE:
    process.env.SESSION_COOKIE_MODE === "cookie" ? "cookie" : "bearer",
  ADMIN_PASSCODE: process.env.ADMIN_PASSCODE || undefined,
  PAYMENT_WEBHOOK_SECRET:
    process.env.PAYMENT_WEBHOOK_SECRET && process.env.PAYMENT_WEBHOOK_SECRET.length >= 16
      ? process.env.PAYMENT_WEBHOOK_SECRET
      : undefined,
  PAYMENT_PROVIDER_BASE_URL: process.env.PAYMENT_PROVIDER_BASE_URL || undefined,
  PAYMENT_PROVIDER_API_KEY: process.env.PAYMENT_PROVIDER_API_KEY || undefined,
  BLOCKCHAIN_RPC_URL: process.env.BLOCKCHAIN_RPC_URL || undefined,
  CREDENTIAL_CONTRACT_ADDRESS: process.env.CREDENTIAL_CONTRACT_ADDRESS || undefined,
  PRIVATE_STORAGE_DIR: process.env.PRIVATE_STORAGE_DIR || undefined,
});
