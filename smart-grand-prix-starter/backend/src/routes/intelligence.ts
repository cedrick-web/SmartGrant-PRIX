import crypto from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import {
  generateGroundedIntelligenceBrief,
  isLlmConfigured,
  LlmNotConfiguredError,
} from "../adapters/llmAdapter.js";
import { db, recordAudit, saveDb } from "../data/store.js";
import { extractArticleBrief, filterArticles } from "../lib/domain.js";
import { isSafeHttpUrl, slugify } from "../lib/security.js";
import { type AuthenticatedRequest, requireAuth, requireRole } from "../middleware/auth.js";

export const intelligenceRouter = Router();

const createArticleSchema = z.object({
  title: z.string().trim().min(6).max(220),
  summary: z.string().trim().min(20).max(500),
  body: z.string().trim().min(50).max(12000),
  topic: z.string().trim().min(2).max(80),
  organizationId: z.string().trim().optional().or(z.literal("")),
  sources: z
    .array(
      z.object({
        title: z.string().trim().min(3).max(220),
        url: z.string().trim().url().max(1000),
        publisher: z.string().trim().max(160).optional().or(z.literal("")),
      }),
    )
    .min(1, "At least one verifiable source record is required"),
});

const aiBriefSchema = z.object({
  query: z.string().trim().min(5, "Enter at least 5 characters for an AI synthesis query").max(400),
  topic: z.string().trim().max(80).optional(),
});

intelligenceRouter.get("/ai-status", (_req, res) => {
  res.json({
    llmConfigured: isLlmConfigured(),
    model: "gemini-4-hydrogen",
  });
});

intelligenceRouter.post("/ai-brief", async (req, res) => {
  const parsed = aiBriefSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid AI research query" });
    return;
  }

  const articles = filterArticles(db.articles, {
    topic: parsed.data.topic,
  });

  try {
    const synthesis = await generateGroundedIntelligenceBrief({
      query: parsed.data.query,
      articles: articles.length > 0 ? articles : db.articles,
    });
    res.json({ synthesis });
  } catch (err) {
    if (err instanceof LlmNotConfiguredError) {
      res.status(503).json({
        error:
          "Server-side Cloud LLM adapter is awaiting GEMINI_API_KEY in Settings -> Secrets. Deterministic article search and extracted takeaways remain available.",
      });
      return;
    }
    const rawMsg = err instanceof Error ? err.message : "Cloud LLM request failed";
    if (rawMsg.includes("API_KEY_INVALID") || rawMsg.includes("API key not valid")) {
      res.status(503).json({
        error:
          "Cloud LLM adapter rejected GEMINI_API_KEY (invalid or placeholder key configured). Deterministic article search and extracted takeaways remain available.",
      });
      return;
    }
    res.status(502).json({
      error: "Cloud LLM request could not be completed upstream. Deterministic article search remains available.",
    });
  }
});

intelligenceRouter.get("/articles", (req, res) => {
  const query = typeof req.query.q === "string" ? req.query.q : undefined;
  const organizationId = typeof req.query.organizationId === "string" ? req.query.organizationId : undefined;
  const topic = typeof req.query.topic === "string" ? req.query.topic : undefined;

  const matched = filterArticles(db.articles, { query, organizationId, topic });
  const enriched = matched.map((article) => {
    const organization = db.organizations.find((o) => o.id === article.organizationId) ?? null;
    const brief = extractArticleBrief(article);
    return {
      ...article,
      organization,
      brief,
    };
  });

  const topics = Array.from(new Set(db.articles.map((a) => a.topic)));

  res.json({
    articles: enriched,
    organizations: db.organizations,
    topics,
    llmConfigured: isLlmConfigured(),
  });
});

intelligenceRouter.get("/articles/:slug", (req, res) => {
  const article = db.articles.find(
    (a) => (a.slug === req.params.slug || a.id === req.params.slug) && Boolean(a.publishedAt),
  );
  if (!article) {
    res.status(404).json({ error: "Intelligence article not found" });
    return;
  }

  const organization = db.organizations.find((o) => o.id === article.organizationId) ?? null;
  res.json({
    article: {
      ...article,
      organization,
      brief: extractArticleBrief(article),
    },
  });
});

intelligenceRouter.post(
  "/articles",
  requireAuth,
  requireRole("ADMIN"),
  (req: AuthenticatedRequest, res) => {
    const parsed = createArticleSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid article submission" });
      return;
    }

    const { title, summary, body, topic, organizationId, sources } = parsed.data;
    for (const src of sources) {
      if (!isSafeHttpUrl(src.url)) {
        res.status(400).json({ error: "Source URLs must use http:// or https://" });
        return;
      }
    }

    const articleId = `art-${crypto.randomUUID().slice(0, 8)}`;
    const baseSlug = slugify(title) || articleId;
    const uniqueSlug = db.articles.some((a) => a.slug === baseSlug)
      ? `${baseSlug}-${crypto.randomUUID().slice(0, 4)}`
      : baseSlug;
    const now = new Date().toISOString();

    const article = {
      id: articleId,
      organizationId: organizationId || null,
      title,
      slug: uniqueSlug,
      summary,
      body,
      topic,
      publishedAt: now,
      createdAt: now,
      sources: sources.map((s) => ({
        id: `src-${crypto.randomUUID().slice(0, 8)}`,
        articleId,
        title: s.title,
        url: s.url,
        publisher: s.publisher || null,
      })),
    };

    db.articles.unshift(article);
    saveDb();

    recordAudit({
      actorId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: "INTELLIGENCE_ARTICLE_PUBLISHED",
      entityType: "Article",
      entityId: article.id,
      metadata: { title: article.title, sourceCount: article.sources.length },
    });

    res.status(201).json({
      article: {
        ...article,
        organization: db.organizations.find((o) => o.id === article.organizationId) ?? null,
        brief: extractArticleBrief(article),
      },
    });
  },
);

intelligenceRouter.get("/organizations", (_req, res) => {
  res.json({ organizations: db.organizations });
});
