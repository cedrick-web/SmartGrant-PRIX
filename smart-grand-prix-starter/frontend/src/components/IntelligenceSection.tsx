import { useEffect, useState } from "react";
import { BookOpen, ExternalLink, Search, Sparkles } from "lucide-react";
import { apiRequest } from "../lib/api";
import { formatDate } from "../lib/formatters";
import type { AiSynthesisResult, ArticleItem, OrganizationItem } from "../types";

interface IntelligenceSectionProps {
  initialSlug?: string | null;
  onClearInitialSlug: () => void;
}

export function IntelligenceSection({
  initialSlug,
  onClearInitialSlug,
}: IntelligenceSectionProps) {
  const [articles, setArticles] = useState<ArticleItem[]>([]);
  const [organizations, setOrganizations] = useState<OrganizationItem[]>([]);
  const [topics, setTopics] = useState<string[]>([]);
  const [llmConfigured, setLlmConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [topicFilter, setTopicFilter] = useState("all");
  const [orgFilter, setOrgFilter] = useState("all");
  const [selectedArticle, setSelectedArticle] = useState<ArticleItem | null>(null);

  // Cloud LLM Adapter state
  const [aiQuery, setAiQuery] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<AiSynthesisResult | null>(null);

  useEffect(() => {
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (query.trim()) params.set("q", query.trim());
        if (topicFilter !== "all") params.set("topic", topicFilter);
        if (orgFilter !== "all") params.set("organizationId", orgFilter);

        const data = await apiRequest<{
          articles: ArticleItem[];
          organizations: OrganizationItem[];
          topics: string[];
          llmConfigured?: boolean;
        }>(`/api/intelligence/articles?${params.toString()}`);

        setArticles(data.articles);
        setOrganizations(data.organizations);
        setTopics(data.topics);
        setLlmConfigured(Boolean(data.llmConfigured));

        if (initialSlug) {
          const match = data.articles.find((a) => a.slug === initialSlug || a.id === initialSlug);
          if (match) setSelectedArticle(match);
          onClearInitialSlug();
        } else if (selectedArticle) {
          const updated = data.articles.find((a) => a.id === selectedArticle.id);
          setSelectedArticle(updated ?? data.articles[0] ?? null);
        } else if (data.articles.length > 0) {
          setSelectedArticle(data.articles[0]);
        } else {
          setSelectedArticle(null);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load intelligence briefs");
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, [query, topicFilter, orgFilter]);

  async function handleAiSynthesis(e: React.FormEvent) {
    e.preventDefault();
    if (aiQuery.trim().length < 5) {
      setAiError("Enter at least 5 characters to query the intelligence synthesis adapter.");
      return;
    }
    setAiBusy(true);
    setAiError(null);
    setAiResult(null);
    try {
      const res = await apiRequest<{ synthesis: AiSynthesisResult }>("/api/intelligence/ai-brief", {
        method: "POST",
        body: {
          query: aiQuery.trim(),
          topic: topicFilter !== "all" ? topicFilter : undefined,
        },
      });
      setAiResult(res.synthesis);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Failed to run Cloud LLM synthesis");
    } finally {
      setAiBusy(false);
    }
  }

  return (
    <section className="sgp-section" aria-labelledby="intelligence-heading">
      <div>
        <p className="sgp-kicker">Motorsport Intelligence Hub</p>
        <h1 id="intelligence-heading" className="sgp-section-title">
          Source-linked industry briefs &amp; ecosystem organizations.
        </h1>
        <p className="sgp-lead" style={{ marginBottom: "24px" }}>
          Every brief pairs structured takeaways with explicit reference records so teams,
          mechanics, and investors can verify underlying sources directly.
        </p>
      </div>

      <div className="sgp-media-frame" style={{ height: "156px", marginBottom: "20px" }}>
        <img
          src="/images/intelligence_rally_telemetry.jpg"
          alt="Rally engineering telemetry and stage pace-note workspace"
          referrerPolicy="no-referrer"
        />
        <div className="sgp-media-scrim">
          <p className="sgp-media-caption" style={{ margin: 0 }}>
            Primary technical briefings, safety advisories, and Rwanda motorsport supply-chain
            research.
          </p>
        </div>
      </div>

      <div className="sgp-toolbar">
        <div className="sgp-filter-row">
          <div className="sgp-field" style={{ minWidth: "240px", flex: "1" }}>
            <label className="sgp-label" htmlFor="intel-search">
              Search briefs, topics, or source titles
            </label>
            <div style={{ position: "relative" }}>
              <input
                id="intel-search"
                className="sgp-input"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search gravel stages, scrutineering, tyres..."
                style={{ paddingLeft: "36px" }}
              />
              <Search
                size={15}
                aria-hidden="true"
                style={{
                  position: "absolute",
                  left: "12px",
                  top: "12px",
                  color: "var(--text-muted)",
                }}
              />
            </div>
          </div>

          <div className="sgp-field" style={{ minWidth: "240px" }}>
            <label className="sgp-label" htmlFor="intel-org">
              Contributing Organization
            </label>
            <select
              id="intel-org"
              className="sgp-select"
              value={orgFilter}
              onChange={(e) => setOrgFilter(e.target.value)}
            >
              <option value="all">All Organizations</option>
              {organizations.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="sgp-segmented" role="tablist" aria-label="Filter by intelligence topic" style={{ marginBottom: "20px" }}>
        <button
          type="button"
          className={`sgp-seg-btn ${topicFilter === "all" ? "is-active" : ""}`}
          onClick={() => setTopicFilter("all")}
        >
          All Topics
        </button>
        {topics.map((topic) => (
          <button
            key={topic}
            type="button"
            className={`sgp-seg-btn ${topicFilter === topic ? "is-active" : ""}`}
            onClick={() => setTopicFilter(topic)}
          >
            {topic}
          </button>
        ))}
      </div>

      <form
        className="sgp-surface"
        style={{ marginBottom: "24px", padding: "18px 20px" }}
        onSubmit={handleAiSynthesis}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "12px",
            flexWrap: "wrap",
            marginBottom: "10px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <Sparkles size={16} aria-hidden="true" style={{ color: "var(--accent-gold)" }} />
            <h2 style={{ fontFamily: "var(--font-display)", fontSize: "16px", margin: 0 }}>
              Grounded Cross-Brief Research Synthesis
            </h2>
          </div>
          <span className="sgp-meta-line" style={{ fontSize: "12px" }}>
            Adapter: {llmConfigured ? "Cloud LLM Connected" : "Server Key Optional (Awaiting GEMINI_API_KEY)"}
          </span>
        </div>

        <div className="sgp-filter-row">
          <div className="sgp-field" style={{ flex: "1", minWidth: "240px" }}>
            <label className="sgp-label" htmlFor="intel-ai-query" style={{ display: "none" }}>
              Research question across published briefs
            </label>
            <input
              id="intel-ai-query"
              className="sgp-input"
              value={aiQuery}
              onChange={(e) => setAiQuery(e.target.value)}
              placeholder="Ask across published Rwanda motorsport briefs (e.g. gravel stage safety & scrutineering priorities)..."
            />
          </div>
          <button type="submit" className="sgp-btn sgp-btn-secondary" disabled={aiBusy}>
            <Sparkles size={15} aria-hidden="true" />
            {aiBusy ? "Synthesizing..." : "Synthesize Briefs"}
          </button>
        </div>

        {aiError && (
          <div className="sgp-alert sgp-alert-error" style={{ marginTop: "12px" }}>
            {aiError}
          </div>
        )}

        {aiResult && (
          <div
            className="sgp-alert sgp-alert-success"
            style={{ marginTop: "14px", display: "flex", flexDirection: "column", gap: "10px" }}
          >
            <div style={{ fontSize: "12px", color: "var(--accent-gold)", fontWeight: 600 }}>
              Synthesized via {aiResult.model} · Grounded in published source records
            </div>
            <p style={{ margin: 0, color: "var(--text-primary)", fontSize: "14px" }}>
              {aiResult.answer}
            </p>
            {aiResult.keyTakeaways.length > 0 && (
              <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "13px", color: "var(--text-secondary)" }}>
                {aiResult.keyTakeaways.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            )}
            {aiResult.citedArticles.length > 0 && (
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                {aiResult.citedArticles.map((cit) => (
                  <button
                    key={cit.id}
                    type="button"
                    className="sgp-btn sgp-btn-ghost sgp-btn-sm"
                    onClick={() => {
                      const match = articles.find((a) => a.id === cit.id);
                      if (match) setSelectedArticle(match);
                    }}
                  >
                    Open Source Brief: {cit.title}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </form>

      {error && <div className="sgp-alert sgp-alert-error">{error}</div>}

      <div className="sgp-split-layout">
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          {loading ? (
            <div className="sgp-surface">Loading sourced briefs...</div>
          ) : articles.length === 0 ? (
            <div className="sgp-surface">
              <p style={{ margin: "0 0 12px", color: "var(--text-secondary)" }}>
                No published intelligence briefs match your filter criteria.
              </p>
              <button
                type="button"
                className="sgp-btn sgp-btn-secondary sgp-btn-sm"
                onClick={() => {
                  setQuery("");
                  setTopicFilter("all");
                  setOrgFilter("all");
                }}
              >
                Reset Brief Filters
              </button>
            </div>
          ) : (
            articles.map((article) => {
              const active = selectedArticle?.id === article.id;
              return (
                <article
                  key={article.id}
                  className="sgp-surface sgp-surface-interactive"
                  style={{ borderColor: active ? "var(--accent-gold)" : undefined }}
                >
                  <div className="sgp-meta-line" style={{ marginBottom: "8px" }}>
                    <span style={{ color: "var(--accent-gold)", fontWeight: 600 }}>
                      {article.topic}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="sgp-tabular">{formatDate(article.publishedAt)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="sgp-tabular">{article.brief.readingMinutes} min read</span>
                    <span aria-hidden="true">·</span>
                    <span className="sgp-tabular">{article.brief.sourceCount} sources</span>
                  </div>
                  <h2 style={{ fontFamily: "var(--font-display)", fontSize: "20px", margin: "0 0 8px" }}>
                    {article.title}
                  </h2>
                  <p style={{ color: "var(--text-secondary)", fontSize: "14px", margin: "0 0 14px" }}>
                    {article.summary}
                  </p>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "12px",
                    }}
                  >
                    <span style={{ fontSize: "13px", color: "var(--text-muted)" }}>
                      {article.organization?.name ?? "Smart Grand Prix Editorial Desk"}
                    </span>
                    <button
                      type="button"
                      className={`sgp-btn sgp-btn-sm ${
                        active ? "sgp-btn-primary" : "sgp-btn-secondary"
                      }`}
                      onClick={() => setSelectedArticle(article)}
                    >
                      <BookOpen size={14} aria-hidden="true" />
                      {active ? "Reading" : "Read Brief"}
                    </button>
                  </div>
                </article>
              );
            })
          )}
        </div>

        <aside className="sgp-surface" aria-label="Article reader and verified sources">
          {selectedArticle ? (
            <div>
              <div className="sgp-meta-line" style={{ marginBottom: "8px" }}>
                <span style={{ color: "var(--accent-gold)", fontWeight: 600 }}>
                  {selectedArticle.topic}
                </span>
                <span aria-hidden="true">·</span>
                <span className="sgp-tabular">{formatDate(selectedArticle.publishedAt)}</span>
              </div>
              <h2 style={{ fontFamily: "var(--font-display)", fontSize: "22px", margin: "0 0 12px" }}>
                {selectedArticle.title}
              </h2>
              <p style={{ color: "var(--text-muted)", fontSize: "13px", margin: "0 0 16px" }}>
                Published with {selectedArticle.organization?.name ?? "Independent Editorial Desk"}
              </p>

              <div
                style={{
                  padding: "14px",
                  background: "var(--bg-surface-alt)",
                  border: "1px solid var(--border-hairline)",
                  borderRadius: "8px",
                  marginBottom: "18px",
                }}
              >
                <h3 style={{ fontSize: "13px", fontWeight: 700, margin: "0 0 8px", color: "var(--accent-gold)" }}>
                  Extracted Key Takeaways
                </h3>
                <ul style={{ margin: 0, paddingLeft: "18px", color: "var(--text-secondary)", fontSize: "13px" }}>
                  {selectedArticle.brief.keyTakeaways.map((point, idx) => (
                    <li key={idx} style={{ marginBottom: "6px" }}>
                      {point}
                    </li>
                  ))}
                </ul>
              </div>

              <p style={{ color: "var(--text-primary)", fontSize: "15px", lineHeight: 1.7, margin: "0 0 20px" }}>
                {selectedArticle.body}
              </p>

              <div style={{ paddingTop: "16px", borderTop: "1px solid var(--border-hairline)" }}>
                <h3 style={{ fontSize: "14px", fontWeight: 600, margin: "0 0 10px" }}>
                  Primary Source Records ({selectedArticle.sources.length})
                </h3>
                <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                  {selectedArticle.sources.map((src) => (
                    <a
                      key={src.id}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: "12px",
                        padding: "10px 12px",
                        border: "1px solid var(--border-hairline)",
                        borderRadius: "6px",
                        background: "var(--bg-input)",
                      }}
                    >
                      <div>
                        <div style={{ fontSize: "13px", fontWeight: 600 }}>{src.title}</div>
                        <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                          {src.publisher ?? "External Source"}
                        </div>
                      </div>
                      <ExternalLink size={14} aria-hidden="true" style={{ flexShrink: 0 }} />
                    </a>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <p style={{ color: "var(--text-muted)", margin: 0 }}>
              Select an intelligence brief to read its full analysis and primary sources.
            </p>
          )}
        </aside>
      </div>

      {organizations.length > 0 && (
        <div style={{ marginTop: "40px" }}>
          <h2 className="sgp-section-title" style={{ fontSize: "22px" }}>
            Ecosystem Organizations &amp; Technical Bodies
          </h2>
          <div className="sgp-grid-2" style={{ marginTop: "16px" }}>
            {organizations.map((org) => (
              <div key={org.id} className="sgp-surface">
                <div className="sgp-meta-line" style={{ marginBottom: "6px" }}>
                  <span style={{ color: "var(--accent-gold)" }}>{org.focusArea}</span>
                </div>
                <h3 style={{ fontFamily: "var(--font-display)", fontSize: "17px", margin: "0 0 8px" }}>
                  {org.name}
                </h3>
                <p style={{ color: "var(--text-secondary)", fontSize: "14px", margin: 0 }}>
                  {org.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
