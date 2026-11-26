import crypto from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import {
  computeProviderFeeMinor,
  verifyTransactionWithProviderS2S,
} from "../adapters/paymentAdapter.js";
import { syncPaymentToMysql } from "../data/prismaSync.js";
import { db, recordAudit, saveDb } from "../data/store.js";
import { canTransitionPaymentStatus } from "../lib/domain.js";
import {
  computeSha256,
  signWebhookPayload,
  verifyWebhookSignature,
} from "../lib/security.js";
import { type AuthenticatedRequest, requireAuth } from "../middleware/auth.js";

export const paymentsRouter = Router();

const createPaymentSchema = z.object({
  provider: z.enum(["rwanda-sandbox-momo", "rwanda-sandbox-card"]),
  purpose: z.string().trim().min(4).max(180),
  amountMinor: z.coerce.number().int().min(1000).max(50000000),
  idempotencyKey: z.string().trim().min(6).max(191),
});

const webhookBodySchema = z.object({
  provider: z.string().trim().min(2).max(80),
  providerEventId: z.string().trim().min(4).max(191),
  transactionId: z.string().trim().min(2),
  status: z.enum(["SUCCEEDED", "FAILED", "CANCELLED"]),
});

function processWebhookEvent(input: z.infer<typeof webhookBodySchema>, rawPayload: string) {
  const existingWebhook = db.webhooks.find((w) => w.providerEventId === input.providerEventId);
  if (existingWebhook) {
    return {
      status: 200,
      body: {
        idempotentReplay: true,
        webhook: existingWebhook,
      },
    };
  }

  const tx = db.payments.find((p) => p.id === input.transactionId);
  if (!tx) {
    return { status: 404, body: { error: "Payment transaction not found" } };
  }

  if (!canTransitionPaymentStatus(tx.status, input.status)) {
    return {
      status: 409,
      body: { error: `Cannot transition payment from ${tx.status} to ${input.status}` },
    };
  }

  const now = new Date().toISOString();
  tx.status = input.status;
  tx.feeMinor = computeProviderFeeMinor(tx.provider, tx.amountMinor);
  tx.updatedAt = now;

  const webhook = {
    id: `whk-${crypto.randomUUID().slice(0, 8)}`,
    provider: input.provider,
    providerEventId: input.providerEventId,
    payloadHash: computeSha256(rawPayload),
    processedAt: now,
    receivedAt: now,
  };
  db.webhooks.unshift(webhook);
  saveDb();
  void syncPaymentToMysql(tx);

  recordAudit({
    actorId: tx.userId,
    actorEmail: "payment-webhook@smartgrandprix.rw",
    action: `PAYMENT_WEBHOOK_${input.status}`,
    entityType: "PaymentTransaction",
    entityId: tx.id,
    metadata: { providerEventId: input.providerEventId, amountMinor: tx.amountMinor },
  });

  return {
    status: 200,
    body: {
      idempotentReplay: false,
      transaction: tx,
      webhook,
    },
  };
}

paymentsRouter.get("/", requireAuth, (req: AuthenticatedRequest, res) => {
  const isAdmin = req.authUser!.roles.includes("ADMIN");
  const transactions = db.payments.filter(
    (p) => isAdmin || p.userId === req.authUser!.id || p.userId === null,
  );
  res.json({
    transactions,
    webhooks: isAdmin ? db.webhooks : [],
  });
});

paymentsRouter.post("/", requireAuth, (req: AuthenticatedRequest, res) => {
  const parsed = createPaymentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid payment payload" });
    return;
  }

  const existing = db.payments.find((p) => p.idempotencyKey === parsed.data.idempotencyKey);
  if (existing) {
    res.status(200).json({
      idempotentReplay: true,
      transaction: existing,
    });
    return;
  }

  const now = new Date().toISOString();
  const tx = {
    id: `pay-${crypto.randomUUID().slice(0, 8)}`,
    provider: parsed.data.provider,
    providerReference: `SGP-${crypto.randomBytes(4).toString("hex").toUpperCase()}`,
    userId: req.authUser!.id,
    purpose: parsed.data.purpose,
    amountMinor: parsed.data.amountMinor,
    feeMinor: computeProviderFeeMinor(parsed.data.provider, parsed.data.amountMinor),
    settlementReference: null,
    s2sVerifiedAt: null,
    currency: "RWF",
    status: "PENDING" as const,
    idempotencyKey: parsed.data.idempotencyKey,
    createdAt: now,
    updatedAt: now,
  };

  db.payments.unshift(tx);
  saveDb();
  void syncPaymentToMysql(tx);

  recordAudit({
    actorId: req.authUser!.id,
    actorEmail: req.authUser!.email,
    action: "PAYMENT_SANDBOX_CREATED",
    entityType: "PaymentTransaction",
    entityId: tx.id,
    metadata: { amountMinor: tx.amountMinor, currency: tx.currency, provider: tx.provider },
  });

  res.status(201).json({ idempotentReplay: false, transaction: tx });
});

paymentsRouter.post("/webhook", (req, res) => {
  const signature = req.header("x-sgp-signature") ?? "";
  const rawPayload = JSON.stringify(req.body ?? {});

  if (!verifyWebhookSignature(rawPayload, signature)) {
    res.status(401).json({ error: "Invalid webhook HMAC signature" });
    return;
  }

  const parsed = webhookBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Malformed webhook event payload" });
    return;
  }

  const result = processWebhookEvent(parsed.data, rawPayload);
  res.status(result.status).json(result.body);
});

paymentsRouter.post("/:id/simulate-webhook", requireAuth, (req: AuthenticatedRequest, res) => {
  const tx = db.payments.find((p) => p.id === req.params.id);
  if (!tx) {
    res.status(404).json({ error: "Payment transaction not found" });
    return;
  }

  const isAllowed =
    req.authUser!.roles.includes("ADMIN") || tx.userId === req.authUser!.id || tx.userId === null;
  if (!isAllowed) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  const outcome = req.body?.status === "FAILED" ? "FAILED" : "SUCCEEDED";
  const eventPayload = {
    provider: tx.provider,
    providerEventId: `evt-${tx.id}-${outcome.toLowerCase()}`,
    transactionId: tx.id,
    status: outcome as "SUCCEEDED" | "FAILED",
  };
  const rawPayload = JSON.stringify(eventPayload);
  const signature = signWebhookPayload(rawPayload);

  if (!verifyWebhookSignature(rawPayload, signature)) {
    res.status(500).json({ error: "Sandbox webhook signing failure" });
    return;
  }

  const result = processWebhookEvent(eventPayload, rawPayload);
  res.status(result.status).json({
    ...result.body,
    signatureVerified: true,
  });
});

paymentsRouter.post("/:id/verify-s2s", requireAuth, async (req: AuthenticatedRequest, res) => {
  const tx = db.payments.find((p) => p.id === req.params.id);
  if (!tx) {
    res.status(404).json({ error: "Payment transaction not found" });
    return;
  }

  const isAllowed =
    req.authUser!.roles.includes("ADMIN") || tx.userId === req.authUser!.id || tx.userId === null;
  if (!isAllowed) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  try {
    const verification = await verifyTransactionWithProviderS2S(tx);
    if (verification.settledStatus !== tx.status && canTransitionPaymentStatus(tx.status, verification.settledStatus)) {
      tx.status = verification.settledStatus;
    }
    tx.feeMinor = verification.feeMinor;
    tx.settlementReference = verification.settlementReference;
    tx.s2sVerifiedAt = verification.verifiedAt;
    tx.updatedAt = verification.verifiedAt;
    saveDb();
    void syncPaymentToMysql(tx);

    recordAudit({
      actorId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: "PAYMENT_S2S_VERIFIED",
      entityType: "PaymentTransaction",
      entityId: tx.id,
      metadata: {
        mode: verification.mode,
        settlementReference: verification.settlementReference,
        feeMinor: verification.feeMinor,
      },
    });

    res.json({ verification, transaction: tx });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : "Server-to-server provider verification failed",
    });
  }
});
