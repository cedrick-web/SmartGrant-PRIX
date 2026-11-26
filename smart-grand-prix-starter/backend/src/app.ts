import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { env } from "./config/env.js";
import { db } from "./data/store.js";
import { getDatabaseStatus } from "./lib/prisma.js";
import { ensurePrivateStorageReady } from "./lib/storage.js";
import { adminRouter } from "./routes/admin.js";
import { authRouter } from "./routes/auth.js";
import { businessesRouter } from "./routes/businesses.js";
import { filesRouter } from "./routes/files.js";
import { intelligenceRouter } from "./routes/intelligence.js";
import { opportunitiesRouter } from "./routes/opportunities.js";
import { paymentsRouter } from "./routes/payments.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const frontendDistDir = path.resolve(__dirname, "../../frontend/dist");

export const app = express();

app.disable("x-powered-by");
app.use(
  helmet({
    contentSecurityPolicy: false,
    xFrameOptions: false,
    crossOriginEmbedderPolicy: false,
  }),
);
app.use(
  cors({
    origin: true,
    credentials: true,
  }),
);
app.use(express.json({ limit: "1mb" }));

app.get("/api/health", (_req, res) => {
  const dbStatus = getDatabaseStatus();
  const storage = ensurePrivateStorageReady();
  const activeSessions = db.sessions.filter(
    (s) => !s.revokedAt && new Date(s.expiresAt).getTime() > Date.now(),
  ).length;

  res.status(200).json({
    status: "ok",
    service: "smart-grand-prix-api",
    environment: env.NODE_ENV,
    uptimeSeconds: Math.round(process.uptime()),
    storageEngine: dbStatus.engine,
    mysqlConfigured: dbStatus.configured,
    mysqlConnected: dbStatus.connected,
    privateStorageReady: storage.ready,
    activeSessions,
    timestamp: new Date().toISOString(),
  });
});

app.get("/api/platform/overview", (_req, res) => {
  const verifiedBusinesses = db.businesses.filter((b) => b.status === "VERIFIED");
  const pendingBusinesses = db.businesses.filter((b) => b.status === "PENDING_REVIEW");
  const publishedArticles = db.articles.filter((a) => Boolean(a.publishedAt));
  const publishedOpportunities = db.opportunities.filter((o) => o.status === "PUBLISHED");
  const issuedCredentials = db.credentials.filter((c) => c.status === "ISSUED");

  res.json({
    metrics: {
      verifiedBusinesses: verifiedBusinesses.length,
      pendingBusinesses: pendingBusinesses.length,
      districtsCovered: new Set(verifiedBusinesses.map((b) => b.district).filter(Boolean)).size,
      publishedArticles: publishedArticles.length,
      sourcedCitations: publishedArticles.reduce((sum, a) => sum + a.sources.length, 0),
      openOpportunities: publishedOpportunities.length,
      issuedCredentials: issuedCredentials.length,
      totalEnquiries: db.enquiries.length,
    },
    featuredBusinesses: verifiedBusinesses.slice(0, 3),
    featuredArticle: publishedArticles[0] ?? null,
    featuredOpportunities: publishedOpportunities.slice(0, 3),
  });
});

app.use("/api/auth", authRouter);
app.use("/api/businesses", businessesRouter);
app.use("/api/intelligence", intelligenceRouter);
app.use("/api/talent", opportunitiesRouter);
app.use("/api/payments", paymentsRouter);
app.use("/api/files", filesRouter);
app.use("/api/admin", adminRouter);

app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Route not found" });
});

app.use(express.static(frontendDistDir));

app.use((_req, res) => {
  res.sendFile(path.join(frontendDistDir, "index.html"));
});
