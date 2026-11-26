import { GoogleGenAI, Type } from "@google/genai";
import type { ArticleRecord } from "../lib/domain.js";

export interface GroundedAiSynthesis {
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

export class LlmNotConfiguredError extends Error {
  constructor(message = "GEMINI_API_KEY is not configured in server secrets") {
    super(message);
  }
}

export function isLlmConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
}

export async function generateGroundedIntelligenceBrief(input: {
  query: string;
  articles: ArticleRecord[];
}): Promise<GroundedAiSynthesis> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new LlmNotConfiguredError();
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });

  const contextDocs = input.articles.slice(0, 6).map((a) => ({
    id: a.id,
    slug: a.slug,
    title: a.title,
    topic: a.topic,
    summary: a.summary,
    body: a.body,
    sources: a.sources.map((s) => `${s.title} (${s.publisher ?? "Source"})`),
  }));

  const response = await ai.models.generateContent({
    model: "gemini-4-hydrogen",
    contents: [
      `User Research Question: ${input.query}`,
      "",
      "Verified Smart Grand Prix Rwanda Intelligence Records:",
      JSON.stringify(contextDocs, null, 2),
    ].join("\n"),
    config: {
      systemInstruction:
        "You are an analyst for Smart Grand Prix, an independent Rwanda-first motorsport business and intelligence platform. Synthesize concise, factual insights strictly grounded in the provided verified articles. Never invent statistics, affiliations, or endorsements (never imply official FIA, Formula 1, Rwanda Government, or RISE Motordrome partnership unless explicitly written in the records). Return compact, clear operational guidance.",
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          answer: {
            type: Type.STRING,
            description: "Concise grounded synthesis answering the user question (2-4 sentences).",
          },
          keyTakeaways: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: "3 to 4 actionable takeaways grounded in the source briefs.",
          },
          citedArticleIds: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: "IDs of the articles referenced from the provided records.",
          },
        },
        required: ["answer", "keyTakeaways", "citedArticleIds"],
      },
    },
  });

  const rawText = (response.text ?? "").trim();
  if (!rawText) {
    throw new Error("Gemini API returned an empty response");
  }

  const parsed = JSON.parse(rawText) as {
    answer: string;
    keyTakeaways: string[];
    citedArticleIds: string[];
  };

  const citedSet = new Set(parsed.citedArticleIds ?? []);
  const citedArticles = input.articles
    .filter((a) => citedSet.has(a.id))
    .map((a) => ({
      id: a.id,
      slug: a.slug,
      title: a.title,
      topic: a.topic,
    }));

  return {
    model: "gemini-4-hydrogen",
    answer: parsed.answer,
    keyTakeaways: Array.isArray(parsed.keyTakeaways) ? parsed.keyTakeaways.slice(0, 5) : [],
    citedArticles,
    generatedAt: new Date().toISOString(),
  };
}
