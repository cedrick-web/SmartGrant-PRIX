import crypto from "node:crypto";
import { env } from "../config/env.js";

const revokedTokenIds = new Set<string>();

export const SESSION_COOKIE_NAME = "sgp_session";

export interface SessionPayload {
  jti: string;
  sub: string;
  email: string;
  exp: number;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, "hex");
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function createSessionToken(userId: string, email: string, ttlSeconds = 60 * 60 * 12): string {
  const payload: SessionPayload = {
    jti: crypto.randomUUID(),
    sub: userId,
    email,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", env.SESSION_SECRET)
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", env.SESSION_SECRET)
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as SessionPayload;
    if (!payload.sub || !payload.jti || typeof payload.exp !== "number") return null;
    if (payload.exp < Math.floor(Date.now() / 1000)) return null;
    if (revokedTokenIds.has(payload.jti)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function revokeSessionToken(jti: string): void {
  revokedTokenIds.add(jti);
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      result[key] = decodeURIComponent(val);
    }
  }
  return result;
}

export function verifyCookieMutationCsrf(input: {
  method: string;
  originHeader?: string;
  hostHeader?: string;
  forwardedHostHeader?: string;
  xRequestedWith?: string;
}): boolean {
  const safeMethods = new Set(["GET", "HEAD", "OPTIONS"]);
  if (safeMethods.has(input.method.toUpperCase())) return true;
  if (input.xRequestedWith && input.xRequestedWith.toLowerCase() === "xmlhttprequest") {
    return true;
  }
  if (!input.originHeader) return false;
  try {
    const originHost = new URL(input.originHeader).host.toLowerCase();
    const expectedHosts = [input.forwardedHostHeader, input.hostHeader]
      .filter((h): h is string => Boolean(h))
      .map((h) => h.split(",")[0].trim().toLowerCase());
    if (expectedHosts.includes(originHost)) return true;
    const frontendHost = new URL(env.FRONTEND_ORIGIN).host.toLowerCase();
    return originHost === frontendHost;
  } catch {
    return false;
  }
}

export function computeSha256(value: string): string {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

export function signWebhookPayload(rawPayload: string): string {
  return crypto
    .createHmac("sha256", env.PAYMENT_WEBHOOK_SECRET)
    .update(rawPayload, "utf8")
    .digest("hex");
}

export function verifyWebhookSignature(rawPayload: string, signatureHex: string): boolean {
  if (!signatureHex) return false;
  const expected = signWebhookPayload(rawPayload);
  const actualBuf = Buffer.from(signatureHex, "utf8");
  const expectedBuf = Buffer.from(expected, "utf8");
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}
