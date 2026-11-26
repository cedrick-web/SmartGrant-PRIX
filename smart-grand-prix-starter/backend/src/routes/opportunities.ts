import crypto from "node:crypto";
import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import {
  anchorCredentialProof,
  verifyCredentialProofOnChain,
} from "../adapters/blockchainAdapter.js";
import { syncCredentialToMysql, syncOpportunityToMysql } from "../data/prismaSync.js";
import { db, recordAudit, saveDb } from "../data/store.js";
import { filterOpportunities } from "../lib/domain.js";
import { computeSha256 } from "../lib/security.js";
import {
  MAX_PRIVATE_UPLOAD_BYTES,
  savePrivateFile,
  validatePrivateUpload,
} from "../lib/storage.js";
import {
  type AuthenticatedRequest,
  authenticateOptional,
  requireAuth,
  requireRole,
} from "../middleware/auth.js";

export const opportunitiesRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PRIVATE_UPLOAD_BYTES },
});

const createOpportunitySchema = z.object({
  title: z.string().trim().min(4).max(180),
  description: z.string().trim().min(20).max(2000),
  type: z.enum(["JOB", "INTERNSHIP", "TRAINING"]),
  organizationName: z.string().trim().min(2).max(180),
  location: z.string().trim().max(120).optional().or(z.literal("")),
  deadline: z.string().trim().optional().or(z.literal("")),
});

const applySchema = z.object({
  coverMessage: z.string().trim().min(10, "Please add a short application note (min 10 chars)").max(1500),
});

const profileSchema = z.object({
  headline: z.string().trim().max(180).optional().or(z.literal("")),
  biography: z.string().trim().max(2000).optional().or(z.literal("")),
  skills: z.string().trim().max(500).optional().or(z.literal("")),
  district: z.string().trim().max(100).optional().or(z.literal("")),
});

const issueCredentialSchema = z.object({
  holderName: z.string().trim().min(2).max(160),
  issuerId: z.string().trim().min(1),
  title: z.string().trim().min(4).max(180),
  expiresAt: z.string().trim().optional().or(z.literal("")),
  network: z.enum(["polygon-amoy-testnet", "hash-only-registry"]).default("hash-only-registry"),
});

const credentialStatusSchema = z.object({
  status: z.enum(["ISSUED", "REVOKED"]),
});

opportunitiesRouter.get("/opportunities", authenticateOptional, (req: AuthenticatedRequest, res) => {
  const query = typeof req.query.q === "string" ? req.query.q : undefined;
  const type = typeof req.query.type === "string" ? req.query.type : undefined;

  const filtered = filterOpportunities(db.opportunities, { query, type, openOnly: true });
  const enriched = filtered.map((opp) => {
    const applicationCount = db.applications.filter((a) => a.opportunityId === opp.id).length;
    const myApplication = req.authUser
      ? db.applications.find((a) => a.opportunityId === opp.id && a.userId === req.authUser!.id) ?? null
      : null;
    return {
      ...opp,
      applicationCount,
      hasApplied: Boolean(myApplication),
      myApplicationStatus: myApplication?.status ?? null,
    };
  });

  res.json({ opportunities: enriched });
});

opportunitiesRouter.post(
  "/opportunities",
  requireAuth,
  requireRole("ADMIN", "BUSINESS_OWNER"),
  (req: AuthenticatedRequest, res) => {
    const parsed = createOpportunitySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid opportunity data" });
      return;
    }

    const now = new Date().toISOString();
    const opportunity = {
      id: `opp-${crypto.randomUUID().slice(0, 8)}`,
      title: parsed.data.title,
      description: parsed.data.description,
      type: parsed.data.type,
      status: "PUBLISHED" as const,
      organizationName: parsed.data.organizationName,
      location: parsed.data.location || null,
      deadline: parsed.data.deadline ? new Date(parsed.data.deadline).toISOString() : null,
      createdAt: now,
      updatedAt: now,
    };

    db.opportunities.unshift(opportunity);
    saveDb();
    void syncOpportunityToMysql(opportunity);

    recordAudit({
      actorId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: "OPPORTUNITY_PUBLISHED",
      entityType: "Opportunity",
      entityId: opportunity.id,
      metadata: { title: opportunity.title, type: opportunity.type },
    });

    res.status(201).json({ opportunity });
  },
);

opportunitiesRouter.post("/opportunities/:id/apply", requireAuth, (req: AuthenticatedRequest, res) => {
  const opp = db.opportunities.find((o) => o.id === req.params.id && o.status === "PUBLISHED");
  if (!opp) {
    res.status(404).json({ error: "Published opportunity not found" });
    return;
  }

  const duplicate = db.applications.find(
    (a) => a.opportunityId === opp.id && a.userId === req.authUser!.id,
  );
  if (duplicate) {
    res.status(409).json({ error: "You have already submitted an application for this opportunity" });
    return;
  }

  const parsed = applySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid application payload" });
    return;
  }

  const application = {
    id: `app-${crypto.randomUUID().slice(0, 8)}`,
    opportunityId: opp.id,
    userId: req.authUser!.id,
    applicantName: req.authUser!.fullName,
    applicantEmail: req.authUser!.email,
    coverMessage: parsed.data.coverMessage,
    status: "SUBMITTED" as const,
    createdAt: new Date().toISOString(),
  };

  db.applications.unshift(application);
  saveDb();

  recordAudit({
    actorId: req.authUser!.id,
    actorEmail: req.authUser!.email,
    action: "OPPORTUNITY_APPLICATION_SUBMITTED",
    entityType: "Application",
    entityId: application.id,
    metadata: { opportunityId: opp.id, title: opp.title },
  });

  res.status(201).json({ application });
});

opportunitiesRouter.get("/my/applications", requireAuth, (req: AuthenticatedRequest, res) => {
  const myApps = db.applications
    .filter((a) => a.userId === req.authUser!.id)
    .map((app) => ({
      ...app,
      opportunity: db.opportunities.find((o) => o.id === app.opportunityId) ?? null,
    }));

  res.json({ applications: myApps });
});

opportunitiesRouter.get(
  "/applications",
  requireAuth,
  requireRole("ADMIN", "BUSINESS_OWNER"),
  (_req, res) => {
    const allApps = db.applications.map((app) => ({
      ...app,
      opportunity: db.opportunities.find((o) => o.id === app.opportunityId) ?? null,
    }));
    res.json({ applications: allApps });
  },
);

const applicationStatusSchema = z.object({
  status: z.enum(["SUBMITTED", "SHORTLISTED", "ACCEPTED", "DECLINED"]),
});

opportunitiesRouter.patch(
  "/applications/:id/status",
  requireAuth,
  requireRole("ADMIN", "BUSINESS_OWNER"),
  (req: AuthenticatedRequest, res) => {
    const appRecord = db.applications.find((a) => a.id === req.params.id);
    if (!appRecord) {
      res.status(404).json({ error: "Application not found" });
      return;
    }

    const parsed = applicationStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid application status" });
      return;
    }

    appRecord.status = parsed.data.status;
    saveDb();

    recordAudit({
      actorId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: `APPLICATION_${parsed.data.status}`,
      entityType: "Application",
      entityId: appRecord.id,
      metadata: { opportunityId: appRecord.opportunityId },
    });

    res.json({ application: appRecord });
  },
);

opportunitiesRouter.get("/profile", requireAuth, (req: AuthenticatedRequest, res) => {
  const profile = db.profiles.find((p) => p.userId === req.authUser!.id) ?? null;
  res.json({ profile });
});

opportunitiesRouter.put("/profile", requireAuth, (req: AuthenticatedRequest, res) => {
  const parsed = profileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid profile update" });
    return;
  }

  const now = new Date().toISOString();
  let profile = db.profiles.find((p) => p.userId === req.authUser!.id);
  if (!profile) {
    profile = {
      id: `prof-${crypto.randomUUID().slice(0, 8)}`,
      userId: req.authUser!.id,
      fullName: req.authUser!.fullName,
      headline: parsed.data.headline || null,
      biography: parsed.data.biography || null,
      skills: parsed.data.skills || null,
      district: parsed.data.district || null,
      createdAt: now,
      updatedAt: now,
    };
    db.profiles.push(profile);
  } else {
    profile.headline = parsed.data.headline || null;
    profile.biography = parsed.data.biography || null;
    profile.skills = parsed.data.skills || null;
    profile.district = parsed.data.district || null;
    profile.updatedAt = now;
  }

  saveDb();
  res.json({ profile });
});

opportunitiesRouter.get("/credentials", (_req, res) => {
  // Never expose raw privateFileKey filesystem path publicly — expose boolean availability only
  const sanitized = db.credentials.map(({ privateFileKey, ...rest }) => ({
    ...rest,
    hasPrivateFile: Boolean(privateFileKey),
  }));
  res.json({
    credentials: sanitized,
    issuers: db.organizations,
  });
});

opportunitiesRouter.get("/credentials/verify", (req, res) => {
  const query = typeof req.query.q === "string" ? req.query.q.trim() : "";
  if (!query) {
    res.status(400).json({ error: "Provide a credential ID or SHA-256 content hash" });
    return;
  }

  const match = db.credentials.find(
    (c) =>
      c.id.toLowerCase() === query.toLowerCase() ||
      c.proof?.contentHash.toLowerCase() === query.toLowerCase(),
  );

  if (!match) {
    res.status(404).json({
      verified: false,
      error: "No credential proof record matched that ID or content hash",
    });
    return;
  }

  const { privateFileKey, ...publicCred } = match;
  res.json({
    verified: match.status === "ISSUED",
    credential: {
      ...publicCred,
      hasPrivateFile: Boolean(privateFileKey),
    },
  });
});

opportunitiesRouter.post("/credentials/:id/verify-chain", async (req, res) => {
  const cred = db.credentials.find((c) => c.id === req.params.id);
  if (!cred) {
    res.status(404).json({ error: "Credential not found" });
    return;
  }

  const verification = await verifyCredentialProofOnChain(cred);
  res.json({ verification });
});

opportunitiesRouter.post(
  "/credentials",
  requireAuth,
  requireRole("ADMIN", "ISSUER"),
  async (req: AuthenticatedRequest, res) => {
    const parsed = issueCredentialSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid credential request" });
      return;
    }

    const issuer = db.organizations.find((o) => o.id === parsed.data.issuerId);
    if (!issuer) {
      res.status(404).json({ error: "Authorized issuing organization not found" });
      return;
    }

    const now = new Date().toISOString();
    const credentialId = `cred-${crypto.randomUUID().slice(0, 8)}`;
    const hashPayload = JSON.stringify({
      credentialId,
      holderName: parsed.data.holderName,
      issuerName: issuer.name,
      title: parsed.data.title,
      issuedAt: now,
    });
    const contentHash = computeSha256(hashPayload);
    const anchor = await anchorCredentialProof({
      contentHash,
      network: parsed.data.network,
    });

    const matchedUser = db.users.find(
      (u) => u.fullName.toLowerCase() === parsed.data.holderName.toLowerCase(),
    );

    const credential = {
      id: credentialId,
      profileId: `prof-${crypto.randomUUID().slice(0, 6)}`,
      holderUserId: matchedUser?.id ?? null,
      holderName: parsed.data.holderName,
      issuerId: issuer.id,
      issuerName: issuer.name,
      title: parsed.data.title,
      issuedAt: now,
      expiresAt: parsed.data.expiresAt ? new Date(parsed.data.expiresAt).toISOString() : null,
      status: "ISSUED" as const,
      privateFileKey: null,
      privateFileName: null,
      privateFileMime: null,
      privateFileSha256: null,
      createdAt: now,
      proof: {
        id: `proof-${crypto.randomUUID().slice(0, 8)}`,
        credentialId,
        network: anchor.network,
        contractAddress: anchor.contractAddress,
        transactionHash: anchor.transactionHash,
        contentHash,
        anchoredAt: anchor.anchoredAt,
        blockNumber: anchor.blockNumber,
        anchorMode: anchor.anchorMode,
      },
    };

    db.credentials.unshift(credential);
    saveDb();
    void syncCredentialToMysql(credential);

    recordAudit({
      actorId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: "CREDENTIAL_ISSUED",
      entityType: "Credential",
      entityId: credential.id,
      metadata: {
        issuerId: issuer.id,
        network: anchor.network,
        anchorMode: anchor.anchorMode,
        contentHash,
      },
    });

    res.status(201).json({
      credential: {
        ...credential,
        hasPrivateFile: false,
      },
    });
  },
);

opportunitiesRouter.post(
  "/credentials/:id/document",
  requireAuth,
  requireRole("ADMIN", "ISSUER"),
  (req: AuthenticatedRequest, res) => {
    const cred = db.credentials.find((c) => c.id === req.params.id);
    if (!cred) {
      res.status(404).json({ error: "Credential not found" });
      return;
    }

    upload.single("file")(req, res, (uploadErr) => {
      if (uploadErr) {
        res.status(400).json({ error: uploadErr.message || "Credential file upload failed" });
        return;
      }
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: "Select a PDF, PNG, or JPEG certificate file to attach" });
        return;
      }

      const validation = validatePrivateUpload(file);
      if (!validation.ok) {
        res.status(400).json({ error: validation.error });
        return;
      }

      const stored = savePrivateFile({
        scope: "credentials",
        ownerId: cred.id,
        ext: validation.ext,
        buffer: file.buffer,
      });

      cred.privateFileKey = stored.storageKey;
      cred.privateFileName = file.originalname;
      cred.privateFileMime = file.mimetype;
      cred.privateFileSha256 = stored.sha256;
      saveDb();
      void syncCredentialToMysql(cred);

      recordAudit({
        actorId: req.authUser!.id,
        actorEmail: req.authUser!.email,
        action: "CREDENTIAL_PRIVATE_ARTIFACT_ATTACHED",
        entityType: "Credential",
        entityId: cred.id,
        metadata: {
          originalName: file.originalname,
          sizeBytes: file.size,
          sha256: stored.sha256,
        },
      });

      res.status(201).json({
        credential: {
          ...cred,
          hasPrivateFile: true,
        },
      });
    });
  },
);

opportunitiesRouter.patch(
  "/credentials/:id/status",
  requireAuth,
  requireRole("ADMIN", "ISSUER"),
  (req: AuthenticatedRequest, res) => {
    const credential = db.credentials.find((c) => c.id === req.params.id);
    if (!credential) {
      res.status(404).json({ error: "Credential not found" });
      return;
    }

    const parsed = credentialStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid status" });
      return;
    }

    credential.status = parsed.data.status;
    saveDb();
    void syncCredentialToMysql(credential);

    recordAudit({
      actorId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: `CREDENTIAL_${parsed.data.status}`,
      entityType: "Credential",
      entityId: credential.id,
      metadata: null,
    });

    res.json({
      credential: {
        ...credential,
        hasPrivateFile: Boolean(credential.privateFileKey),
      },
    });
  },
);
