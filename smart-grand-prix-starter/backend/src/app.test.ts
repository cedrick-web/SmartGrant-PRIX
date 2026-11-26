import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { app } from "./app.js";
import { signWebhookPayload } from "./lib/security.js";

function startTestServer(): Promise<{ server: http.Server; baseUrl: string }> {
  return new Promise((resolve) => {
    const server = app.listen(0, "127.0.0.1", () => {
      const addr = server.address() as AddressInfo;
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

test("API smoke, RBAC, persistent sessions, private uploads, S2S payments, and chain verification", async () => {
  const { server, baseUrl } = await startTestServer();

  try {
    // 1. Health & overview endpoints
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = (await healthRes.json()) as {
      status: string;
      service: string;
      privateStorageReady: boolean;
    };
    assert.equal(healthJson.status, "ok");
    assert.equal(healthJson.service, "smart-grand-prix-api");
    assert.equal(healthJson.privateStorageReady, true);

    const overviewRes = await fetch(`${baseUrl}/api/platform/overview`);
    assert.equal(overviewRes.status, 200);
    const overviewJson = (await overviewRes.json()) as {
      metrics: { verifiedBusinesses: number; publishedArticles: number };
    };
    assert.ok(overviewJson.metrics.verifiedBusinesses >= 5);
    assert.ok(overviewJson.metrics.publishedArticles >= 4);

    // 2. Protected admin route rejects unauthenticated callers
    const unauthAdminRes = await fetch(`${baseUrl}/api/admin/overview`);
    assert.equal(unauthAdminRes.status, 401);

    // 3. Register member & business owner accounts
    const suffix = Date.now();
    const memberEmail = `smoke-member-${suffix}@smartgrandprix.rw`;
    const ownerEmail = `smoke-owner-${suffix}@smartgrandprix.rw`;

    const memberRegRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: memberEmail,
        password: "RwandaMotorsport2026!",
        fullName: "Smoke Test Engineer",
        accountType: "MEMBER",
      }),
    });
    assert.equal(memberRegRes.status, 201);
    const memberRegJson = (await memberRegRes.json()) as { token: string; user: { roles: string[] } };
    assert.ok(memberRegJson.token);
    assert.deepEqual(memberRegJson.user.roles, ["MEMBER"]);

    const ownerRegRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: ownerEmail,
        password: "RwandaWorkshop2026!",
        fullName: "Workshop Director",
        accountType: "BUSINESS_OWNER",
      }),
    });
    assert.equal(ownerRegRes.status, 201);
    const ownerRegJson = (await ownerRegRes.json()) as { token: string };

    const forbiddenAdminRes = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: { Authorization: `Bearer ${memberRegJson.token}` },
    });
    assert.equal(forbiddenAdminRes.status, 403);

    // 4. Opportunity application + duplicate guard
    const applyRes = await fetch(`${baseUrl}/api/talent/opportunities/opp-1/apply`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${memberRegJson.token}`,
      },
      body: JSON.stringify({
        coverMessage: "Five years of rally suspension and drivetrain maintenance in Kigali.",
      }),
    });
    assert.equal(applyRes.status, 201);

    const dupApplyRes = await fetch(`${baseUrl}/api/talent/opportunities/opp-1/apply`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${memberRegJson.token}`,
      },
      body: JSON.stringify({
        coverMessage: "Duplicate application attempt.",
      }),
    });
    assert.equal(dupApplyRes.status, 409);

    // 5. Business registration + Private verification file upload + Authorized download check
    const bizRes = await fetch(`${baseUrl}/api/businesses`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${ownerRegJson.token}`,
      },
      body: JSON.stringify({
        name: `Test Homologation Workshop ${suffix}`,
        district: "Gasabo",
        categories: ["Rally Preparation"],
        description: "Comprehensive FIA spec roll-cage welding and rally prep workshop in Kigali.",
      }),
    });
    assert.equal(bizRes.status, 201);
    const bizJson = (await bizRes.json()) as { business: { id: string } };

    const form = new FormData();
    form.set("documentType", "RDB Registration Certificate");
    form.set("file", new Blob(["%PDF-1.4 Smart Grand Prix Verification Doc"], { type: "application/pdf" }), "rdb-cert.pdf");

    const uploadRes = await fetch(`${baseUrl}/api/businesses/${bizJson.business.id}/documents`, {
      method: "POST",
      headers: { Authorization: `Bearer ${ownerRegJson.token}` },
      body: form,
    });
    assert.equal(uploadRes.status, 201);
    const uploadJson = (await uploadRes.json()) as { document: { id: string; sha256: string } };
    assert.equal(uploadJson.document.sha256.length, 64);

    // Cross-user unauthorized download is blocked (403)
    const unauthFileRes = await fetch(`${baseUrl}/api/files/business-documents/${uploadJson.document.id}`, {
      headers: { Authorization: `Bearer ${memberRegJson.token}` },
    });
    assert.equal(unauthFileRes.status, 403);

    // Business owner download succeeds (200)
    const ownerFileRes = await fetch(`${baseUrl}/api/files/business-documents/${uploadJson.document.id}`, {
      headers: { Authorization: `Bearer ${ownerRegJson.token}` },
    });
    assert.equal(ownerFileRes.status, 200);
    const downloadedText = await ownerFileRes.text();
    assert.ok(downloadedText.includes("Smart Grand Prix Verification Doc"));

    // 6. Credential proof lookup & blockchain proof verification
    const credRes = await fetch(`${baseUrl}/api/talent/credentials/verify?q=cred-1`);
    assert.equal(credRes.status, 200);
    const credJson = (await credRes.json()) as { verified: boolean };
    assert.equal(credJson.verified, true);

    const chainRes = await fetch(`${baseUrl}/api/talent/credentials/cred-2/verify-chain`, {
      method: "POST",
    });
    assert.equal(chainRes.status, 200);
    const chainJson = (await chainRes.json()) as { verification: { hashMatches: boolean; network: string } };
    assert.equal(chainJson.verification.hashMatches, true);
    assert.equal(chainJson.verification.network, "polygon-amoy-testnet");

    // 7. Payment idempotency + HMAC webhook + S2S verification
    const idempKey = `smoke-pay-${suffix}`;
    const payRes1 = await fetch(`${baseUrl}/api/payments`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${memberRegJson.token}`,
      },
      body: JSON.stringify({
        provider: "rwanda-sandbox-momo",
        purpose: "Smoke Test Fee",
        amountMinor: 25000,
        idempotencyKey: idempKey,
      }),
    });
    assert.equal(payRes1.status, 201);
    const payJson1 = (await payRes1.json()) as { transaction: { id: string } };

    const payRes2 = await fetch(`${baseUrl}/api/payments`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${memberRegJson.token}`,
      },
      body: JSON.stringify({
        provider: "rwanda-sandbox-momo",
        purpose: "Smoke Test Fee",
        amountMinor: 25000,
        idempotencyKey: idempKey,
      }),
    });
    assert.equal(payRes2.status, 200);
    const payJson2 = (await payRes2.json()) as { idempotentReplay: boolean; transaction: { id: string } };
    assert.equal(payJson2.idempotentReplay, true);
    assert.equal(payJson2.transaction.id, payJson1.transaction.id);

    const badWebhookRes = await fetch(`${baseUrl}/api/payments/webhook`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-SGP-Signature": "deadbeef",
      },
      body: JSON.stringify({
        provider: "rwanda-sandbox-momo",
        providerEventId: `evt-${suffix}`,
        transactionId: payJson1.transaction.id,
        status: "SUCCEEDED",
      }),
    });
    assert.equal(badWebhookRes.status, 401);

    const goodWebhookBody = JSON.stringify({
      provider: "rwanda-sandbox-momo",
      providerEventId: `evt-ok-${suffix}`,
      transactionId: payJson1.transaction.id,
      status: "SUCCEEDED",
    });
    const goodWebhookRes = await fetch(`${baseUrl}/api/payments/webhook`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-SGP-Signature": signWebhookPayload(goodWebhookBody),
      },
      body: goodWebhookBody,
    });
    assert.equal(goodWebhookRes.status, 200);

    const s2sRes = await fetch(`${baseUrl}/api/payments/${payJson1.transaction.id}/verify-s2s`, {
      method: "POST",
      headers: { Authorization: `Bearer ${memberRegJson.token}` },
    });
    assert.equal(s2sRes.status, 200);
    const s2sJson = (await s2sRes.json()) as {
      verification: { verified: boolean; feeMinor: number; settlementReference: string };
    };
    assert.equal(s2sJson.verification.verified, true);
    assert.ok(s2sJson.verification.feeMinor > 0);
    assert.ok(s2sJson.verification.settlementReference);

    // 8. Persistent session listing + Logout revokes token
    const sessionsRes = await fetch(`${baseUrl}/api/auth/sessions`, {
      headers: { Authorization: `Bearer ${memberRegJson.token}` },
    });
    assert.equal(sessionsRes.status, 200);
    const sessionsJson = (await sessionsRes.json()) as { sessions: Array<{ isCurrent: boolean }> };
    assert.ok(sessionsJson.sessions.some((s) => s.isCurrent));

    const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: "POST",
      headers: { Authorization: `Bearer ${memberRegJson.token}` },
    });
    assert.equal(logoutRes.status, 200);

    const afterLogoutRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${memberRegJson.token}` },
    });
    assert.equal(afterLogoutRes.status, 401);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
