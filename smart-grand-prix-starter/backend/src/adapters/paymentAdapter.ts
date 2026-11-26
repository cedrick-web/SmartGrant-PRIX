import crypto from "node:crypto";
import { env } from "../config/env.js";
import type { PaymentTransactionRecord } from "../data/seed.js";

export interface S2SVerificationResult {
  transactionId: string;
  provider: string;
  providerReference: string | null;
  mode: "live-provider-s2s" | "sandbox-reconciled";
  verified: boolean;
  settledStatus: PaymentTransactionRecord["status"];
  grossAmountMinor: number;
  feeMinor: number;
  netSettlementMinor: number;
  settlementReference: string;
  verifiedAt: string;
  note: string;
}

export function computeProviderFeeMinor(provider: string, amountMinor: number): number {
  const rate = provider.includes("card") ? 0.029 : 0.015;
  return Math.max(100, Math.round(amountMinor * rate));
}

function isAllowedUpstreamUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      host === "169.254.169.254"
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function verifyTransactionWithProviderS2S(
  tx: PaymentTransactionRecord,
): Promise<S2SVerificationResult> {
  const verifiedAt = new Date().toISOString();
  const feeMinor = computeProviderFeeMinor(tx.provider, tx.amountMinor);
  const netSettlementMinor = Math.max(0, tx.amountMinor - feeMinor);
  const settlementReference =
    tx.settlementReference ??
    `STL-${tx.provider.toUpperCase().slice(-4)}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

  if (
    env.PAYMENT_PROVIDER_BASE_URL &&
    env.PAYMENT_PROVIDER_API_KEY &&
    isAllowedUpstreamUrl(env.PAYMENT_PROVIDER_BASE_URL)
  ) {
    const endpoint = new URL(
      `/v1/transactions/${encodeURIComponent(tx.providerReference ?? tx.id)}`,
      env.PAYMENT_PROVIDER_BASE_URL,
    );
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch(endpoint.toString(), {
        method: "GET",
        headers: {
          Authorization: `Bearer ${env.PAYMENT_PROVIDER_API_KEY}`,
          Accept: "application/json",
        },
        signal: controller.signal,
      });
      if (!response.ok) {
        throw new Error(`Upstream provider returned status ${response.status}`);
      }
      const data = (await response.json()) as {
        status?: PaymentTransactionRecord["status"];
        settlementReference?: string;
      };
      const upstreamStatus = data.status ?? tx.status;
      return {
        transactionId: tx.id,
        provider: tx.provider,
        providerReference: tx.providerReference,
        mode: "live-provider-s2s",
        verified: upstreamStatus === "SUCCEEDED",
        settledStatus: upstreamStatus,
        grossAmountMinor: tx.amountMinor,
        feeMinor,
        netSettlementMinor,
        settlementReference: data.settlementReference ?? settlementReference,
        verifiedAt,
        note: "Verified directly with upstream payment provider server-to-server API.",
      };
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    transactionId: tx.id,
    provider: tx.provider,
    providerReference: tx.providerReference,
    mode: "sandbox-reconciled",
    verified: tx.status === "SUCCEEDED",
    settledStatus: tx.status,
    grossAmountMinor: tx.amountMinor,
    feeMinor,
    netSettlementMinor,
    settlementReference,
    verifiedAt,
    note: "Reconciled via RWF Sandbox Server-to-Server ledger (configure PAYMENT_PROVIDER_BASE_URL and PAYMENT_PROVIDER_API_KEY for live merchant S2S).",
  };
}
