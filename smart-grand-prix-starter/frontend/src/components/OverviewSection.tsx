import { ArrowRight, ShieldCheck } from "lucide-react";
import { formatDate } from "../lib/formatters";
import type { PlatformOverview } from "../types";

export type PlatformTab = "overview" | "directory" | "intelligence" | "opportunities" | "workspace";

interface OverviewSectionProps {
  overview: PlatformOverview | null;
  loading: boolean;
  onNavigate: (tab: PlatformTab) => void;
  onSelectBusiness: (slug: string) => void;
  onSelectArticle: (slug: string) => void;
}

const pillars: Array<{
  index: string;
  title: string;
  description: string;
  tab: PlatformTab;
  actionLabel: string;
}> = [
  {
    index: "01",
    title: "Business Directory",
    description:
      "Search verified motorsport workshops, diagnostic labs, parts importers, and logistics providers across Rwanda's districts and send direct service enquiries.",
    tab: "directory",
    actionLabel: "Browse Directory",
  },
  {
    index: "02",
    title: "Motorsport Intelligence",
    description:
      "Read sourced technical briefs, stage infrastructure notes, and supply-chain benchmarks linked directly to primary reference records.",
    tab: "intelligence",
    actionLabel: "Open Intelligence Hub",
  },
  {
    index: "03",
    title: "Talent & Credentials",
    description:
      "Apply to mechanic jobs, telemetry internships, and marshal training cohorts, or verify SHA-256 credential proofs issued by participating organizations.",
    tab: "opportunities",
    actionLabel: "Explore Opportunities",
  },
];

export function OverviewSection({
  overview,
  loading,
  onNavigate,
  onSelectBusiness,
  onSelectArticle,
}: OverviewSectionProps) {
  const metrics = overview?.metrics;

  return (
    <div>
      <section className="sgp-hero-grid" aria-labelledby="hero-heading">
        <div className="sgp-hero-copy">
          <p className="sgp-kicker">Rwanda-First Motorsport Ecosystem</p>
          <h1 id="hero-heading" className="sgp-display-title">
            Connecting Rwanda’s motorsport and automotive ecosystem.
          </h1>
          <p className="sgp-lead">
            Discover verified technical workshops, follow source-linked industry intelligence,
            and access career, training, and credential pathways built for Rwanda.
          </p>
          <div className="sgp-hero-actions">
            <button
              type="button"
              className="sgp-btn sgp-btn-primary"
              onClick={() => onNavigate("directory")}
            >
              Explore Business Directory
              <ArrowRight size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="sgp-btn sgp-btn-secondary"
              onClick={() => onNavigate("workspace")}
            >
              Submit a Business
            </button>
          </div>
          <div className="sgp-meta-line" style={{ marginTop: "22px" }}>
            <ShieldCheck size={15} aria-hidden="true" style={{ color: "var(--accent-gold)" }} />
            <span>Independent platform</span>
            <span aria-hidden="true">·</span>
            <span>English-first interface</span>
            <span aria-hidden="true">·</span>
            <span>Verified directory &amp; sourced briefs</span>
          </div>
        </div>

        <div className="sgp-media-frame">
          <img
            src="/images/hero_kigali_motorsport.jpg"
            alt="Rally engineering crew preparing a competition vehicle in a Kigali workshop"
            referrerPolicy="no-referrer"
          />
          <div className="sgp-media-scrim">
            <p className="sgp-media-caption" style={{ margin: 0 }}>
              Kigali &amp; regional service bays — verified technical providers, telemetry desks,
              and marshal operations across {metrics?.districtsCovered ?? 5} districts.
            </p>
          </div>
        </div>
      </section>

      <section className="sgp-kpi-strip" aria-label="Ecosystem coverage summary">
        <div className="sgp-kpi-item">
          <p className="sgp-kpi-value">{loading ? "—" : metrics?.verifiedBusinesses ?? 0}</p>
          <p className="sgp-kpi-label">Verified Businesses in Rwanda</p>
        </div>
        <div className="sgp-kpi-item">
          <p className="sgp-kpi-value">{loading ? "—" : metrics?.publishedArticles ?? 0}</p>
          <p className="sgp-kpi-label">
            Sourced Briefs ({metrics?.sourcedCitations ?? 0} citations)
          </p>
        </div>
        <div className="sgp-kpi-item">
          <p className="sgp-kpi-value">{loading ? "—" : metrics?.openOpportunities ?? 0}</p>
          <p className="sgp-kpi-label">Open Jobs, Internships &amp; Training</p>
        </div>
        <div className="sgp-kpi-item">
          <p className="sgp-kpi-value">{loading ? "—" : metrics?.issuedCredentials ?? 0}</p>
          <p className="sgp-kpi-label">Verified Credential Proof Records</p>
        </div>
      </section>

      <section className="sgp-section" aria-labelledby="pillars-heading">
        <p className="sgp-kicker">Core Architecture</p>
        <h2 id="pillars-heading" className="sgp-section-title">
          Three connected starting points for Rwanda’s motorsport economy.
        </h2>

        <div className="sgp-grid-3" style={{ marginTop: "24px" }}>
          {pillars.map((pillar) => (
            <article key={pillar.index} className="sgp-surface sgp-surface-interactive">
              <div className="sgp-meta-line" style={{ marginBottom: "18px" }}>
                <span className="sgp-mono" style={{ color: "var(--accent-gold)", fontWeight: 600 }}>
                  {pillar.index}
                </span>
                <span aria-hidden="true">·</span>
                <span>Core Module</span>
              </div>
              <h3
                style={{
                  fontFamily: "var(--font-display)",
                  fontSize: "20px",
                  margin: "0 0 10px",
                }}
              >
                {pillar.title}
              </h3>
              <p style={{ color: "var(--text-secondary)", fontSize: "14px", margin: "0 0 20px" }}>
                {pillar.description}
              </p>
              <button
                type="button"
                className="sgp-btn sgp-btn-ghost sgp-btn-sm"
                onClick={() => onNavigate(pillar.tab)}
              >
                {pillar.actionLabel}
                <ArrowRight size={14} aria-hidden="true" />
              </button>
            </article>
          ))}
        </div>
      </section>

      {overview && (
        <section className="sgp-section" style={{ paddingTop: 0 }} aria-label="Featured records">
          <div className="sgp-grid-2">
            <div className="sgp-surface">
              <p className="sgp-kicker">Verified Directory Spotlight</p>
              <h3 className="sgp-section-title" style={{ fontSize: "22px" }}>
                Active technical providers
              </h3>
              <div style={{ display: "flex", flexDirection: "column", gap: "14px", marginTop: "16px" }}>
                {overview.featuredBusinesses.map((biz) => (
                  <div
                    key={biz.id}
                    style={{
                      paddingTop: "12px",
                      borderTop: "1px solid var(--border-hairline)",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "12px",
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600, fontSize: "15px" }}>{biz.name}</div>
                      <div className="sgp-meta-line">
                        <span>{biz.district ?? "Rwanda"}</span>
                        <span aria-hidden="true">·</span>
                        <span>{biz.categories.join(" / ")}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="sgp-btn sgp-btn-ghost sgp-btn-sm"
                      onClick={() => onSelectBusiness(biz.slug)}
                    >
                      Inspect
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {overview.featuredArticle && (
              <div className="sgp-surface">
                <p className="sgp-kicker">Latest Intelligence Dispatch</p>
                <h3 className="sgp-section-title" style={{ fontSize: "22px" }}>
                  {overview.featuredArticle.title}
                </h3>
                <div className="sgp-meta-line" style={{ marginBottom: "12px" }}>
                  <span>{overview.featuredArticle.topic}</span>
                  <span aria-hidden="true">·</span>
                  <span className="sgp-tabular">
                    {formatDate(overview.featuredArticle.publishedAt)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="sgp-tabular">
                    {overview.featuredArticle.sources.length} verified sources
                  </span>
                </div>
                <p style={{ color: "var(--text-secondary)", fontSize: "14px", margin: "0 0 18px" }}>
                  {overview.featuredArticle.summary}
                </p>
                <button
                  type="button"
                  className="sgp-btn sgp-btn-secondary sgp-btn-sm"
                  onClick={() => onSelectArticle(overview.featuredArticle!.slug)}
                >
                  Read Brief &amp; Sources
                </button>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
