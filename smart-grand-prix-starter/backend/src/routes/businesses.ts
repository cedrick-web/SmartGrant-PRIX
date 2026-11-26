import crypto from "node:crypto";
import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import {
  syncBusinessDocumentToMysql,
  syncBusinessToMysql,
  syncEnquiryToMysql,
  syncServiceToMysql,
} from "../data/prismaSync.js";
import { db, recordAudit, saveDb } from "../data/store.js";
import { filterBusinesses } from "../lib/domain.js";
import { isSafeHttpUrl, slugify } from "../lib/security.js";
import {
  MAX_PRIVATE_UPLOAD_BYTES,
  savePrivateFile,
  validatePrivateUpload,
} from "../lib/storage.js";
import {
  type AuthenticatedRequest,
  authenticateOptional,
  requireAuth,
} from "../middleware/auth.js";

export const businessesRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PRIVATE_UPLOAD_BYTES },
});

const createBusinessSchema = z.object({
  name: z.string().trim().min(3).max(180),
  description: z.string().trim().min(20).max(2000),
  email: z.string().trim().email().max(191).optional().or(z.literal("")),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  website: z.string().trim().max(255).optional().or(z.literal("")),
  district: z.string().trim().min(2).max(100),
  categories: z.array(z.string().trim().min(2).max(100)).min(1).max(4),
});

const createServiceSchema = z.object({
  name: z.string().trim().min(3).max(160),
  description: z.string().trim().min(10).max(1000),
  isPublished: z.boolean().default(true),
});

const toggleServiceSchema = z.object({
  isPublished: z.boolean(),
});

const createEnquirySchema = z.object({
  serviceId: z.string().trim().optional().or(z.literal("")),
  senderName: z.string().trim().min(2).max(160),
  senderEmail: z.string().trim().email().max(191),
  message: z.string().trim().min(10, "Message must be at least 10 characters").max(2000),
});

const updateEnquiryStatusSchema = z.object({
  status: z.enum(["NEW", "REVIEWED", "RESPONDED"]),
});

const uploadDocMetaSchema = z.object({
  documentType: z
    .string()
    .trim()
    .min(2, "Specify document type (e.g. RDB Certificate)")
    .max(80),
});

businessesRouter.get("/", authenticateOptional, (req: AuthenticatedRequest, res) => {
  const query = typeof req.query.q === "string" ? req.query.q : undefined;
  const district = typeof req.query.district === "string" ? req.query.district : undefined;
  const category = typeof req.query.category === "string" ? req.query.category : undefined;
  const includePending = req.query.includePending === "true";

  const isAdmin = req.authUser?.roles.includes("ADMIN") ?? false;
  const allowedStatuses: Array<"VERIFIED" | "PENDING_REVIEW"> =
    includePending && isAdmin ? ["VERIFIED", "PENDING_REVIEW"] : ["VERIFIED"];

  const filtered = filterBusinesses(
    db.businesses,
    {
      query,
      district,
      category,
      verifiedOnly: !(includePending && isAdmin),
    },
    allowedStatuses,
  );

  const enriched = filtered.map((biz) => {
    const services = db.services.filter((s) => s.businessId === biz.id && s.isPublished);
    const enquiryCount = db.enquiries.filter((e) => e.businessId === biz.id).length;
    return {
      ...biz,
      services,
      enquiryCount,
    };
  });

  res.json({
    businesses: enriched,
    categories: db.categories,
    districts: db.districts,
  });
});

businessesRouter.get("/my/owned", requireAuth, (req: AuthenticatedRequest, res) => {
  const isAdmin = req.authUser!.roles.includes("ADMIN");
  const owned = db.businesses.filter((b) => isAdmin || b.ownerUserId === req.authUser!.id);

  const enriched = owned.map((biz) => ({
    ...biz,
    services: db.services.filter((s) => s.businessId === biz.id),
    documents: db.businessDocuments.filter((d) => d.businessId === biz.id),
    enquiries: db.enquiries
      .filter((e) => e.businessId === biz.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  }));

  res.json({ businesses: enriched });
});

businessesRouter.get("/:id/documents", requireAuth, (req: AuthenticatedRequest, res) => {
  const biz = db.businesses.find((b) => b.id === req.params.id);
  if (!biz) {
    res.status(404).json({ error: "Business not found" });
    return;
  }
  const isAllowed =
    req.authUser!.roles.includes("ADMIN") || biz.ownerUserId === req.authUser!.id;
  if (!isAllowed) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  const documents = db.businessDocuments.filter((d) => d.businessId === biz.id);
  res.json({ documents });
});

businessesRouter.post("/:id/documents", requireAuth, (req: AuthenticatedRequest, res) => {
  const biz = db.businesses.find((b) => b.id === req.params.id);
  if (!biz) {
    res.status(404).json({ error: "Business not found" });
    return;
  }
  const isAllowed =
    req.authUser!.roles.includes("ADMIN") || biz.ownerUserId === req.authUser!.id;
  if (!isAllowed) {
    res.status(403).json({ error: "Only the business owner or an administrator can upload verification files" });
    return;
  }

  upload.single("file")(req, res, (uploadErr) => {
    if (uploadErr) {
      res.status(400).json({ error: uploadErr.message || "File upload failed" });
      return;
    }

    const parsedMeta = uploadDocMetaSchema.safeParse(req.body);
    if (!parsedMeta.success) {
      res.status(400).json({ error: parsedMeta.error.issues[0]?.message ?? "Document type is required" });
      return;
    }

    const file = req.file;
    if (!file) {
      res.status(400).json({ error: "Select a verification file (PDF, PNG, JPEG, or TXT) to upload" });
      return;
    }

    const validation = validatePrivateUpload(file);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const stored = savePrivateFile({
      scope: "businesses",
      ownerId: biz.id,
      ext: validation.ext,
      buffer: file.buffer,
    });

    const docRecord = {
      id: `doc-${crypto.randomUUID().slice(0, 8)}`,
      businessId: biz.id,
      documentType: parsedMeta.data.documentType,
      originalName: file.originalname,
      mimeType: file.mimetype,
      sizeBytes: file.size,
      sha256: stored.sha256,
      storageKey: stored.storageKey,
      uploadedByUserId: req.authUser!.id,
      uploadedAt: new Date().toISOString(),
    };

    db.businessDocuments.unshift(docRecord);
    saveDb();
    void syncBusinessDocumentToMysql(docRecord);

    recordAudit({
      actorId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: "BUSINESS_DOCUMENT_UPLOADED",
      entityType: "BusinessDocument",
      entityId: docRecord.id,
      metadata: {
        businessId: biz.id,
        documentType: docRecord.documentType,
        sizeBytes: docRecord.sizeBytes,
        sha256: docRecord.sha256,
      },
    });

    res.status(201).json({ document: docRecord });
  });
});

businessesRouter.get("/:slugOrId", authenticateOptional, (req: AuthenticatedRequest, res) => {
  const key = req.params.slugOrId;
  const biz = db.businesses.find((b) => b.id === key || b.slug === key);
  if (!biz) {
    res.status(404).json({ error: "Business not found" });
    return;
  }

  const isOwnerOrAdmin =
    Boolean(req.authUser) &&
    (req.authUser!.roles.includes("ADMIN") || biz.ownerUserId === req.authUser!.id);

  if (biz.status !== "VERIFIED" && !isOwnerOrAdmin) {
    res.status(404).json({ error: "Business is not publicly verified" });
    return;
  }

  const services = db.services.filter(
    (s) => s.businessId === biz.id && (isOwnerOrAdmin || s.isPublished),
  );

  res.json({
    business: {
      ...biz,
      services,
      enquiryCount: db.enquiries.filter((e) => e.businessId === biz.id).length,
    },
  });
});

businessesRouter.post("/", requireAuth, (req: AuthenticatedRequest, res) => {
  const parsed = createBusinessSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid business submission" });
    return;
  }

  const data = parsed.data;
  if (data.website && !isSafeHttpUrl(data.website)) {
    res.status(400).json({ error: "Website URL must use http:// or https://" });
    return;
  }

  const baseSlug = slugify(data.name) || `business-${crypto.randomUUID().slice(0, 6)}`;
  const uniqueSlug = db.businesses.some((b) => b.slug === baseSlug)
    ? `${baseSlug}-${crypto.randomUUID().slice(0, 4)}`
    : baseSlug;

  const now = new Date().toISOString();
  const business = {
    id: `biz-${crypto.randomUUID().slice(0, 8)}`,
    name: data.name,
    slug: uniqueSlug,
    description: data.description,
    email: data.email || req.authUser!.email,
    phone: data.phone || null,
    website: data.website || null,
    district: data.district,
    status: "PENDING_REVIEW" as const,
    categories: data.categories,
    ownerUserId: req.authUser!.id,
    createdAt: now,
    updatedAt: now,
  };

  db.businesses.unshift(business);

  const userRecord = db.users.find((u) => u.id === req.authUser!.id);
  if (userRecord && !userRecord.roles.includes("BUSINESS_OWNER")) {
    userRecord.roles.push("BUSINESS_OWNER");
  }
  saveDb();
  void syncBusinessToMysql(business);

  recordAudit({
    actorId: req.authUser!.id,
    actorEmail: req.authUser!.email,
    action: "BUSINESS_SUBMITTED_FOR_REVIEW",
    entityType: "Business",
    entityId: business.id,
    metadata: { name: business.name, district: business.district },
  });

  res.status(201).json({ business });
});

businessesRouter.post("/:id/services", requireAuth, (req: AuthenticatedRequest, res) => {
  const biz = db.businesses.find((b) => b.id === req.params.id);
  if (!biz) {
    res.status(404).json({ error: "Business not found" });
    return;
  }

  const isAllowed =
    req.authUser!.roles.includes("ADMIN") || biz.ownerUserId === req.authUser!.id;
  if (!isAllowed) {
    res.status(403).json({ error: "Only the business owner or an administrator can manage services" });
    return;
  }

  const parsed = createServiceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid service payload" });
    return;
  }

  const now = new Date().toISOString();
  const service = {
    id: `srv-${crypto.randomUUID().slice(0, 8)}`,
    businessId: biz.id,
    name: parsed.data.name,
    description: parsed.data.description,
    isPublished: parsed.data.isPublished,
    createdAt: now,
    updatedAt: now,
  };

  db.services.push(service);
  saveDb();
  void syncServiceToMysql(service);

  recordAudit({
    actorId: req.authUser!.id,
    actorEmail: req.authUser!.email,
    action: "SERVICE_ADDED",
    entityType: "Service",
    entityId: service.id,
    metadata: { businessId: biz.id, name: service.name },
  });

  res.status(201).json({ service });
});

businessesRouter.patch("/:id/services/:serviceId", requireAuth, (req: AuthenticatedRequest, res) => {
  const biz = db.businesses.find((b) => b.id === req.params.id);
  if (!biz) {
    res.status(404).json({ error: "Business not found" });
    return;
  }

  const isAllowed =
    req.authUser!.roles.includes("ADMIN") || biz.ownerUserId === req.authUser!.id;
  if (!isAllowed) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  const service = db.services.find((s) => s.id === req.params.serviceId && s.businessId === biz.id);
  if (!service) {
    res.status(404).json({ error: "Service not found" });
    return;
  }

  const parsed = toggleServiceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid service update" });
    return;
  }

  service.isPublished = parsed.data.isPublished;
  service.updatedAt = new Date().toISOString();
  saveDb();
  void syncServiceToMysql(service);

  res.json({ service });
});

businessesRouter.post("/:id/enquiries", authenticateOptional, (req: AuthenticatedRequest, res) => {
  const biz = db.businesses.find((b) => b.id === req.params.id && b.status === "VERIFIED");
  if (!biz) {
    res.status(404).json({ error: "Verified business not found" });
    return;
  }

  const parsed = createEnquirySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid enquiry fields" });
    return;
  }

  const { serviceId, senderName, senderEmail, message } = parsed.data;
  if (serviceId) {
    const validService = db.services.some((s) => s.id === serviceId && s.businessId === biz.id);
    if (!validService) {
      res.status(400).json({ error: "Selected service does not belong to this business" });
      return;
    }
  }

  const enquiry = {
    id: `enq-${crypto.randomUUID().slice(0, 8)}`,
    businessId: biz.id,
    serviceId: serviceId || null,
    senderId: req.authUser?.id ?? null,
    senderName,
    senderEmail,
    message,
    status: "NEW" as const,
    createdAt: new Date().toISOString(),
  };

  db.enquiries.unshift(enquiry);
  saveDb();
  void syncEnquiryToMysql(enquiry);

  recordAudit({
    actorId: req.authUser?.id ?? null,
    actorEmail: senderEmail,
    action: "ENQUIRY_SUBMITTED",
    entityType: "Enquiry",
    entityId: enquiry.id,
    metadata: { businessId: biz.id, businessName: biz.name },
  });

  res.status(201).json({
    enquiry,
    enquiryCount: db.enquiries.filter((e) => e.businessId === biz.id).length,
  });
});

businessesRouter.patch("/enquiries/:enquiryId/status", requireAuth, (req: AuthenticatedRequest, res) => {
  const enquiry = db.enquiries.find((e) => e.id === req.params.enquiryId);
  if (!enquiry) {
    res.status(404).json({ error: "Enquiry not found" });
    return;
  }

  const biz = db.businesses.find((b) => b.id === enquiry.businessId);
  const isAllowed =
    req.authUser!.roles.includes("ADMIN") || (biz && biz.ownerUserId === req.authUser!.id);
  if (!isAllowed) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  const parsed = updateEnquiryStatusSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid enquiry status" });
    return;
  }

  enquiry.status = parsed.data.status;
  saveDb();

  res.json({ enquiry });
});
