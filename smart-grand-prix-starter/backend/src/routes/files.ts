import { Router } from "express";
import { db, recordAudit } from "../data/store.js";
import { readPrivateFile } from "../lib/storage.js";
import { type AuthenticatedRequest, requireAuth } from "../middleware/auth.js";

export const filesRouter = Router();

filesRouter.use(requireAuth);

filesRouter.get("/business-documents/:docId", (req: AuthenticatedRequest, res) => {
  const doc = db.businessDocuments.find((d) => d.id === req.params.docId);
  if (!doc) {
    res.status(404).json({ error: "Verification document not found" });
    return;
  }

  const biz = db.businesses.find((b) => b.id === doc.businessId);
  const isAuthorized =
    req.authUser!.roles.includes("ADMIN") ||
    (biz && biz.ownerUserId === req.authUser!.id) ||
    doc.uploadedByUserId === req.authUser!.id;

  if (!isAuthorized) {
    res.status(403).json({ error: "Not authorized to access this private verification document" });
    return;
  }

  const buffer = readPrivateFile(doc.storageKey);
  if (!buffer) {
    res.status(404).json({ error: "Private file object missing on storage volume" });
    return;
  }

  recordAudit({
    actorId: req.authUser!.id,
    actorEmail: req.authUser!.email,
    action: "PRIVATE_BUSINESS_DOCUMENT_DOWNLOADED",
    entityType: "BusinessDocument",
    entityId: doc.id,
    metadata: { businessId: doc.businessId, documentType: doc.documentType },
  });

  const safeFilename = doc.originalName.replace(/[^a-zA-Z0-9._-]/g, "_");
  res.setHeader("Content-Type", doc.mimeType);
  res.setHeader("Content-Disposition", `attachment; filename="${safeFilename}"`);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "no-store");
  res.send(buffer);
});

filesRouter.get("/credentials/:credId", (req: AuthenticatedRequest, res) => {
  const cred = db.credentials.find((c) => c.id === req.params.credId);
  if (!cred || !cred.privateFileKey) {
    res.status(404).json({ error: "Private credential artifact not found" });
    return;
  }

  const isAuthorized =
    req.authUser!.roles.includes("ADMIN") ||
    req.authUser!.roles.includes("ISSUER") ||
    cred.holderUserId === req.authUser!.id ||
    cred.holderName.toLowerCase() === req.authUser!.fullName.toLowerCase();

  if (!isAuthorized) {
    res.status(403).json({ error: "Not authorized to download this credential document" });
    return;
  }

  const buffer = readPrivateFile(cred.privateFileKey);
  if (!buffer) {
    res.status(404).json({ error: "Private credential file missing on storage volume" });
    return;
  }

  recordAudit({
    actorId: req.authUser!.id,
    actorEmail: req.authUser!.email,
    action: "PRIVATE_CREDENTIAL_FILE_DOWNLOADED",
    entityType: "Credential",
    entityId: cred.id,
    metadata: null,
  });

  const safeFilename = (cred.privateFileName ?? `${cred.id}.pdf`).replace(/[^a-zA-Z0-9._-]/g, "_");
  res.setHeader("Content-Type", cred.privateFileMime ?? "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="${safeFilename}"`);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "no-store");
  res.send(buffer);
});
