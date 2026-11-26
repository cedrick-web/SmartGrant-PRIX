export type UserStatus = "PENDING" | "ACTIVE" | "SUSPENDED";
export type RoleName = "ADMIN" | "BUSINESS_OWNER" | "ISSUER" | "MEMBER";
export type BusinessStatus = "DRAFT" | "PENDING_REVIEW" | "VERIFIED" | "REJECTED" | "SUSPENDED";
export type OpportunityType = "JOB" | "INTERNSHIP" | "TRAINING";
export type OpportunityStatus = "DRAFT" | "PUBLISHED" | "CLOSED" | "ARCHIVED";
export type CredentialStatus = "PENDING" | "ISSUED" | "REVOKED" | "EXPIRED";
export type PaymentStatus = "CREATED" | "PENDING" | "SUCCEEDED" | "FAILED" | "REFUNDED" | "CANCELLED";

export interface ServiceRecord {
  id: string;
  businessId: string;
  name: string;
  description: string;
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BusinessRecord {
  id: string;
  name: string;
  slug: string;
  description: string;
  email: string | null;
  phone: string | null;
  website: string | null;
  district: string | null;
  status: BusinessStatus;
  categories: string[];
  ownerUserId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ArticleSourceRecord {
  id: string;
  articleId: string;
  title: string;
  url: string;
  publisher: string | null;
}

export interface ArticleRecord {
  id: string;
  organizationId: string | null;
  title: string;
  slug: string;
  summary: string | null;
  body: string;
  topic: string;
  publishedAt: string | null;
  createdAt: string;
  sources: ArticleSourceRecord[];
}

export interface OpportunityRecord {
  id: string;
  title: string;
  description: string;
  type: OpportunityType;
  status: OpportunityStatus;
  organizationName: string;
  location: string | null;
  deadline: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CredentialProofRecord {
  id: string;
  credentialId: string;
  network: string;
  contractAddress: string | null;
  transactionHash: string | null;
  contentHash: string;
  anchoredAt: string | null;
  blockNumber?: string | null;
  anchorMode?: "local-registry" | "live-rpc-testnet" | "sandbox-testnet";
}

export interface CredentialRecord {
  id: string;
  profileId: string;
  holderUserId?: string | null;
  holderName: string;
  issuerId: string;
  issuerName: string;
  title: string;
  issuedAt: string;
  expiresAt: string | null;
  status: CredentialStatus;
  privateFileKey?: string | null;
  privateFileName?: string | null;
  privateFileMime?: string | null;
  privateFileSha256?: string | null;
  createdAt: string;
  proof: CredentialProofRecord | null;
}

export interface BusinessDocumentRecord {
  id: string;
  businessId: string;
  documentType: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  storageKey: string;
  uploadedByUserId: string | null;
  uploadedAt: string;
}

export interface SessionRecord {
  jti: string;
  userId: string;
  email: string;
  authMode: "bearer" | "cookie";
  userAgent: string | null;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
}

export interface BusinessFilterInput {
  query?: string;
  district?: string;
  category?: string;
  verifiedOnly?: boolean;
}

export function filterBusinesses(
  businesses: BusinessRecord[],
  input: BusinessFilterInput,
  allowedStatuses: BusinessStatus[] = ["VERIFIED"],
): BusinessRecord[] {
  const q = (input.query ?? "").trim().toLowerCase();
  const district = (input.district ?? "").trim().toLowerCase();
  const category = (input.category ?? "").trim().toLowerCase();

  return businesses.filter((biz) => {
    if (input.verifiedOnly !== false && !allowedStatuses.includes(biz.status)) {
      return false;
    }
    if (input.verifiedOnly === true && biz.status !== "VERIFIED") {
      return false;
    }
    if (district && district !== "all") {
      if ((biz.district ?? "").toLowerCase() !== district) return false;
    }
    if (category && category !== "all") {
      const matchesCat = biz.categories.some((c) => c.toLowerCase() === category);
      if (!matchesCat) return false;
    }
    if (q) {
      const haystack = [
        biz.name,
        biz.description,
        biz.district ?? "",
        ...biz.categories,
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

export interface ArticleFilterInput {
  query?: string;
  organizationId?: string;
  topic?: string;
}

export function filterArticles(articles: ArticleRecord[], input: ArticleFilterInput): ArticleRecord[] {
  const q = (input.query ?? "").trim().toLowerCase();
  const orgId = (input.organizationId ?? "").trim();
  const topic = (input.topic ?? "").trim().toLowerCase();

  return articles
    .filter((article) => {
      if (!article.publishedAt) return false;
      if (orgId && orgId !== "all" && article.organizationId !== orgId) return false;
      if (topic && topic !== "all" && article.topic.toLowerCase() !== topic) return false;
      if (q) {
        const haystack = [
          article.title,
          article.summary ?? "",
          article.body,
          article.topic,
          ...article.sources.map((s) => `${s.title} ${s.publisher ?? ""}`),
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""));
}

export function extractArticleBrief(article: ArticleRecord): {
  readingMinutes: number;
  keyTakeaways: string[];
  sourceCount: number;
} {
  const words = article.body.trim().split(/\s+/).filter(Boolean).length;
  const readingMinutes = Math.max(1, Math.ceil(words / 200));

  const sentences = article.body
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 30);

  const keyTakeaways = sentences.slice(0, 3);
  if (keyTakeaways.length === 0 && article.summary) {
    keyTakeaways.push(article.summary);
  }

  return {
    readingMinutes,
    keyTakeaways,
    sourceCount: article.sources.length,
  };
}

export interface OpportunityFilterInput {
  query?: string;
  type?: string;
  openOnly?: boolean;
  now?: Date;
}

export function filterOpportunities(
  opportunities: OpportunityRecord[],
  input: OpportunityFilterInput,
): OpportunityRecord[] {
  const q = (input.query ?? "").trim().toLowerCase();
  const type = (input.type ?? "").trim().toUpperCase();
  const nowMs = (input.now ?? new Date()).getTime();

  return opportunities.filter((opp) => {
    if (opp.status !== "PUBLISHED") return false;
    if (input.openOnly !== false && opp.deadline) {
      const deadlineMs = Date.parse(opp.deadline);
      if (!Number.isNaN(deadlineMs) && deadlineMs < nowMs) {
        return false;
      }
    }
    if (type && type !== "ALL" && opp.type !== type) return false;
    if (q) {
      const haystack = [
        opp.title,
        opp.description,
        opp.organizationName,
        opp.location ?? "",
        opp.type,
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

const VALID_BUSINESS_TRANSITIONS: Record<BusinessStatus, BusinessStatus[]> = {
  DRAFT: ["PENDING_REVIEW"],
  PENDING_REVIEW: ["VERIFIED", "REJECTED", "SUSPENDED"],
  VERIFIED: ["SUSPENDED"],
  REJECTED: ["PENDING_REVIEW", "VERIFIED"],
  SUSPENDED: ["VERIFIED", "REJECTED"],
};

export function canTransitionBusinessStatus(current: BusinessStatus, next: BusinessStatus): boolean {
  if (current === next) return true;
  return VALID_BUSINESS_TRANSITIONS[current]?.includes(next) ?? false;
}

const VALID_PAYMENT_TRANSITIONS: Record<PaymentStatus, PaymentStatus[]> = {
  CREATED: ["PENDING", "SUCCEEDED", "FAILED", "CANCELLED"],
  PENDING: ["SUCCEEDED", "FAILED", "CANCELLED"],
  SUCCEEDED: ["REFUNDED"],
  FAILED: ["PENDING", "CANCELLED"],
  REFUNDED: [],
  CANCELLED: [],
};

export function canTransitionPaymentStatus(current: PaymentStatus, next: PaymentStatus): boolean {
  if (current === next) return true;
  return VALID_PAYMENT_TRANSITIONS[current]?.includes(next) ?? false;
}

export function formatRwf(amountMinor: number): string {
  return `RWF ${new Intl.NumberFormat("en-RW").format(amountMinor)}`;
}
