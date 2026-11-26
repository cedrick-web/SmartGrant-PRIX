export type RoleName = "ADMIN" | "BUSINESS_OWNER" | "ISSUER" | "MEMBER";
export type BusinessStatus = "DRAFT" | "PENDING_REVIEW" | "VERIFIED" | "REJECTED" | "SUSPENDED";
export type OpportunityType = "JOB" | "INTERNSHIP" | "TRAINING";
export type CredentialStatus = "PENDING" | "ISSUED" | "REVOKED" | "EXPIRED";
export type PaymentStatus = "CREATED" | "PENDING" | "SUCCEEDED" | "FAILED" | "REFUNDED" | "CANCELLED";

export interface PublicUser {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  status: "PENDING" | "ACTIVE" | "SUSPENDED";
  roles: RoleName[];
  createdAt: string;
}

export interface SessionItem {
  jti: string;
  userId: string;
  email: string;
  authMode: "bearer" | "cookie";
  userAgent: string | null;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
  isCurrent?: boolean;
}

export interface ProfessionalProfile {
  id: string;
  userId: string;
  fullName: string;
  headline: string | null;
  biography: string | null;
  skills: string | null;
  district: string | null;
  updatedAt: string;
}

export interface ServiceItem {
  id: string;
  businessId: string;
  name: string;
  description: string;
  isPublished: boolean;
  createdAt: string;
}

export interface BusinessDocumentItem {
  id: string;
  businessId: string;
  documentType: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  uploadedAt: string;
}

export interface BusinessItem {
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
  services: ServiceItem[];
  enquiryCount: number;
  createdAt: string;
}

export interface EnquiryItem {
  id: string;
  businessId: string;
  serviceId: string | null;
  senderName: string;
  senderEmail: string;
  message: string;
  status: "NEW" | "REVIEWED" | "RESPONDED";
  createdAt: string;
}

export interface OwnedBusinessItem extends BusinessItem {
  enquiries: EnquiryItem[];
  documents?: BusinessDocumentItem[];
}

export interface OrganizationItem {
  id: string;
  name: string;
  description: string | null;
  website: string | null;
  focusArea: string;
}

export interface ArticleSourceItem {
  id: string;
  title: string;
  url: string;
  publisher: string | null;
}

export interface ArticleItem {
  id: string;
  organizationId: string | null;
  organization: OrganizationItem | null;
  title: string;
  slug: string;
  summary: string | null;
  body: string;
  topic: string;
  publishedAt: string | null;
  sources: ArticleSourceItem[];
  brief: {
    readingMinutes: number;
    keyTakeaways: string[];
    sourceCount: number;
  };
}

export interface AiSynthesisResult {
  model: string;
  answer: string;
  keyTakeaways: string[];
  citedArticles: Array<{
    id: string;
    slug: string;
    title: string;
    topic: string;
  }>;
  generatedAt: string;
}

export interface OpportunityItem {
  id: string;
  title: string;
  description: string;
  type: OpportunityType;
  status: string;
  organizationName: string;
  location: string | null;
  deadline: string | null;
  applicationCount: number;
  hasApplied: boolean;
  myApplicationStatus: string | null;
}

export interface ApplicationItem {
  id: string;
  opportunityId: string;
  applicantName?: string;
  applicantEmail?: string;
  coverMessage: string | null;
  status: string;
  createdAt: string;
  opportunity: OpportunityItem | null;
}

export interface CredentialItem {
  id: string;
  holderName: string;
  issuerId: string;
  issuerName: string;
  title: string;
  issuedAt: string;
  expiresAt: string | null;
  status: CredentialStatus;
  hasPrivateFile?: boolean;
  privateFileName?: string | null;
  proof: {
    network: string;
    contractAddress: string | null;
    transactionHash: string | null;
    contentHash: string;
    anchoredAt: string | null;
    blockNumber?: string | null;
    anchorMode?: string;
  } | null;
}

export interface ChainVerificationResult {
  credentialId: string;
  hashMatches: boolean;
  network: string;
  anchorMode: string;
  blockNumber: string | null;
  transactionHash: string | null;
  contractAddress: string | null;
  liveRpcReachable: boolean;
  verifiedAt: string;
  note: string;
}

export interface PaymentTransactionItem {
  id: string;
  provider: string;
  providerReference: string | null;
  purpose: string;
  amountMinor: number;
  feeMinor?: number;
  settlementReference?: string | null;
  s2sVerifiedAt?: string | null;
  currency: string;
  status: PaymentStatus;
  idempotencyKey: string;
  createdAt: string;
  updatedAt: string;
}

export interface S2SVerificationResult {
  transactionId: string;
  provider: string;
  providerReference: string | null;
  mode: string;
  verified: boolean;
  settledStatus: PaymentStatus;
  grossAmountMinor: number;
  feeMinor: number;
  netSettlementMinor: number;
  settlementReference: string;
  verifiedAt: string;
  note: string;
}

export interface ReleaseGateCheck {
  id: string;
  label: string;
  status: "PASS" | "SANDBOX" | "FALLBACK" | "PARTIAL" | "ATTENTION";
  detail: string;
}

export interface ReleaseGateReport {
  generatedAt: string;
  environment: string;
  storageEngine: string;
  mysqlConfigured: boolean;
  mysqlConnected: boolean;
  mysqlError: string | null;
  checks: ReleaseGateCheck[];
}

export interface AuditLogItem {
  id: string;
  actorEmail: string | null;
  action: string;
  entityType: string;
  entityId: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface PlatformOverview {
  metrics: {
    verifiedBusinesses: number;
    pendingBusinesses: number;
    districtsCovered: number;
    publishedArticles: number;
    sourcedCitations: number;
    openOpportunities: number;
    issuedCredentials: number;
    totalEnquiries: number;
  };
  featuredBusinesses: BusinessItem[];
  featuredArticle: ArticleItem | null;
  featuredOpportunities: OpportunityItem[];
}
