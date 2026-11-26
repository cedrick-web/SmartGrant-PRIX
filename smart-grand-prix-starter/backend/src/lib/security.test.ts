import test from "node:test";
import assert from "node:assert/strict";
import {
  computeSha256,
  createSessionToken,
  hashPassword,
  isSafeHttpUrl,
  parseCookies,
  revokeSessionToken,
  signWebhookPayload,
  verifyCookieMutationCsrf,
  verifyPassword,
  verifySessionToken,
  verifyWebhookSignature,
} from "./security.js";
import { resolveSafeStoragePath, validatePrivateUpload } from "./storage.js";

test("scrypt password hashing verifies matching password and rejects wrong password", () => {
  const hash = hashPassword("KigaliMotorsport2026!");
  assert.equal(verifyPassword("KigaliMotorsport2026!", hash), true);
  assert.equal(verifyPassword("wrong-password", hash), false);
});

test("session token creation, verification, and revocation work cleanly", () => {
  const token = createSessionToken("usr-123", "driver@smartgrandprix.rw");
  const payload = verifySessionToken(token);
  assert.ok(payload);
  assert.equal(payload.sub, "usr-123");
  assert.equal(payload.email, "driver@smartgrandprix.rw");

  revokeSessionToken(payload.jti);
  assert.equal(verifySessionToken(token), null);
});

test("webhook HMAC signature verification rejects tampered payloads", () => {
  const body = JSON.stringify({ transactionId: "pay-1", status: "SUCCEEDED" });
  const sig = signWebhookPayload(body);
  assert.equal(verifyWebhookSignature(body, sig), true);
  assert.equal(verifyWebhookSignature(body.replace("SUCCEEDED", "FAILED"), sig), false);
});

test("isSafeHttpUrl blocks javascript and data schemes", () => {
  assert.equal(isSafeHttpUrl("https://www.fia.com/safety"), true);
  assert.equal(isSafeHttpUrl("http://localhost:3000"), true);
  assert.equal(isSafeHttpUrl("javascript:alert(1)"), false);
  assert.equal(isSafeHttpUrl("data:text/html,<script>"), false);
  assert.equal(computeSha256("sgp").length, 64);
});

test("cookie parsing and CSRF Origin check block cross-site mutations", () => {
  const parsed = parseCookies("sgp_session=abc.def; theme=dark");
  assert.equal(parsed.sgp_session, "abc.def");

  assert.equal(
    verifyCookieMutationCsrf({
      method: "POST",
      originHeader: "https://evil.example",
      hostHeader: "localhost:3000",
    }),
    false,
  );
  assert.equal(
    verifyCookieMutationCsrf({
      method: "POST",
      originHeader: "http://localhost:3000",
      hostHeader: "localhost:3000",
    }),
    true,
  );
});

test("private storage rejects path traversal and unsupported file MIME types", () => {
  assert.equal(resolveSafeStoragePath("../../etc/passwd"), null);
  assert.ok(resolveSafeStoragePath("businesses/biz-1/doc.pdf"));

  const rejected = validatePrivateUpload({
    originalname: "malware.exe",
    mimetype: "application/x-msdownload",
    size: 100,
    buffer: Buffer.from("test"),
  });
  assert.equal(rejected.ok, false);

  const accepted = validatePrivateUpload({
    originalname: "certificate.pdf",
    mimetype: "application/pdf",
    size: 12,
    buffer: Buffer.from("%PDF-1.4\ntest"),
  });
  assert.equal(accepted.ok, true);
});
