import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { env } from "../config/env.js";

const ALLOWED_MIME_TYPES: Record<string, string> = {
  "application/pdf": ".pdf",
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "text/plain": ".txt",
};

export const MAX_PRIVATE_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

export function getPrivateStorageRoot(): string {
  return path.resolve(env.PRIVATE_STORAGE_DIR);
}

export function ensurePrivateStorageReady(): { ready: boolean; rootDir: string } {
  const rootDir = getPrivateStorageRoot();
  try {
    fs.mkdirSync(path.join(rootDir, "businesses"), { recursive: true });
    fs.mkdirSync(path.join(rootDir, "credentials"), { recursive: true });
    return { ready: true, rootDir };
  } catch {
    return { ready: false, rootDir };
  }
}

export function resolveSafeStoragePath(storageKey: string): string | null {
  const cleanKey = storageKey.replace(/^\/+/, "");
  if (!cleanKey || cleanKey.includes("\0")) return null;
  const baseDir = getPrivateStorageRoot();
  const resolved = path.resolve(baseDir, cleanKey);
  if (!resolved.startsWith(baseDir + path.sep)) {
    return null;
  }
  return resolved;
}

export function validatePrivateUpload(file: {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}): { ok: true; ext: string } | { ok: false; error: string } {
  if (!file || !file.buffer || file.size <= 0) {
    return { ok: false, error: "Uploaded file is empty" };
  }
  if (file.size > MAX_PRIVATE_UPLOAD_BYTES) {
    return { ok: false, error: "File exceeds 5 MB upload limit" };
  }
  const ext = ALLOWED_MIME_TYPES[file.mimetype];
  if (!ext) {
    return {
      ok: false,
      error: "Unsupported file format. Allowed formats: PDF, PNG, JPEG, TXT.",
    };
  }
  return { ok: true, ext };
}

export function savePrivateFile(input: {
  scope: "businesses" | "credentials";
  ownerId: string;
  ext: string;
  buffer: Buffer;
}): { storageKey: string; sha256: string } {
  const safeOwner = input.ownerId.replace(/[^a-zA-Z0-9_-]/g, "");
  if (!safeOwner) {
    throw new Error("Invalid storage owner identifier");
  }
  ensurePrivateStorageReady();

  const fileName = `${crypto.randomUUID()}${input.ext}`;
  const relativeKey = path.posix.join(input.scope, safeOwner, fileName);
  const fullPath = resolveSafeStoragePath(relativeKey);
  if (!fullPath) {
    throw new Error("Path confinement check failed");
  }

  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  const tmpPath = `${fullPath}.tmp`;
  fs.writeFileSync(tmpPath, input.buffer);
  fs.renameSync(tmpPath, fullPath);

  const sha256 = crypto.createHash("sha256").update(input.buffer).digest("hex");
  return { storageKey: relativeKey, sha256 };
}

export function readPrivateFile(storageKey: string): Buffer | null {
  const resolved = resolveSafeStoragePath(storageKey);
  if (!resolved || !fs.existsSync(resolved)) {
    return null;
  }
  return fs.readFileSync(resolved);
}
