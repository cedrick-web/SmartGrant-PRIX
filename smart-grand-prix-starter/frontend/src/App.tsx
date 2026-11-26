import { useEffect, useState } from "react";
import { DirectorySection } from "./components/DirectorySection";
import { IntelligenceSection } from "./components/IntelligenceSection";
import { OverviewSection, type PlatformTab } from "./components/OverviewSection";
import { TalentCredentialsSection } from "./components/TalentCredentialsSection";
import { WorkspaceSection } from "./components/WorkspaceSection";
import { apiRequest } from "./lib/api";
import type { PlatformOverview, PublicUser } from "./types";

export default function App() {
  const [activeTab, setActiveTab] = useState<PlatformTab>("overview");
  const [overview, setOverview] = useState<PlatformOverview | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);

  // In-memory auth session state (never stored in localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<PublicUser | null>(null);

  const [pendingBusinessSlug, setPendingBusinessSlug] = useState<string | null>(null);
  const [pendingArticleSlug, setPendingArticleSlug] = useState<string | null>(null);

  async function loadOverview() {
    setOverviewLoading(true);
    try {
      const data = await apiRequest<PlatformOverview>("/api/platform/overview");
      setOverview(data);
    } catch {
      // Keep UI usable even if overview fetch momentarily fails
    } finally {
      setOverviewLoading(false);
    }
  }

  useEffect(() => {
    void loadOverview();
  }, []);

  async function handleLogout() {
    if (token) {
      await apiRequest("/api/auth/logout", { method: "POST", token }).catch(() => {});
    }
    setToken(null);
    setCurrentUser(null);
  }

  return (
    <div>
      <header className="sgp-header">
        <div className="sgp-header-inner">
          <a
            href="#overview"
            className="sgp-brand"
            aria-label="Smart Grand Prix home"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab("overview");
            }}
          >
            <span className="sgp-brand-mark" aria-hidden="true">
              SG
            </span>
            <span>SMART GRAND PRIX</span>
          </a>

          <nav className="sgp-nav" aria-label="Primary navigation">
            <button
              type="button"
              className={`sgp-nav-link ${activeTab === "overview" ? "is-active" : ""}`}
              onClick={() => setActiveTab("overview")}
            >
              Overview
            </button>
            <button
              type="button"
              className={`sgp-nav-link ${activeTab === "directory" ? "is-active" : ""}`}
              onClick={() => setActiveTab("directory")}
            >
              Directory
            </button>
            <button
              type="button"
              className={`sgp-nav-link ${activeTab === "intelligence" ? "is-active" : ""}`}
              onClick={() => setActiveTab("intelligence")}
            >
              Intelligence
            </button>
            <button
              type="button"
              className={`sgp-nav-link ${activeTab === "opportunities" ? "is-active" : ""}`}
              onClick={() => setActiveTab("opportunities")}
            >
              Opportunities
            </button>
          </nav>

          <div className="sgp-header-action">
            <button
              type="button"
              className="sgp-btn sgp-btn-primary sgp-btn-sm"
              onClick={() => setActiveTab("workspace")}
            >
              {currentUser ? "Workspace" : "Sign In"}
            </button>
          </div>
        </div>
      </header>

      <main className="sgp-shell">
        {activeTab === "overview" && (
          <OverviewSection
            overview={overview}
            loading={overviewLoading}
            onNavigate={setActiveTab}
            onSelectBusiness={(slug) => {
              setPendingBusinessSlug(slug);
              setActiveTab("directory");
            }}
            onSelectArticle={(slug) => {
              setPendingArticleSlug(slug);
              setActiveTab("intelligence");
            }}
          />
        )}

        {activeTab === "directory" && (
          <DirectorySection
            token={token}
            currentUser={currentUser}
            initialSlug={pendingBusinessSlug}
            onClearInitialSlug={() => setPendingBusinessSlug(null)}
            onRequireAuth={() => setActiveTab("workspace")}
            onDataChanged={() => {
              void loadOverview();
            }}
          />
        )}

        {activeTab === "intelligence" && (
          <IntelligenceSection
            initialSlug={pendingArticleSlug}
            onClearInitialSlug={() => setPendingArticleSlug(null)}
          />
        )}

        {activeTab === "opportunities" && (
          <TalentCredentialsSection
            token={token}
            onRequireAuth={() => setActiveTab("workspace")}
            onDataChanged={() => {
              void loadOverview();
            }}
          />
        )}

        {activeTab === "workspace" && (
          <WorkspaceSection
            token={token}
            currentUser={currentUser}
            onAuthenticated={(newToken, newUser) => {
              setToken(newToken);
              setCurrentUser(newUser);
            }}
            onLogout={() => {
              void handleLogout();
            }}
            onDataChanged={() => {
              void loadOverview();
            }}
          />
        )}
      </main>

      <footer className="sgp-shell">
        <div className="sgp-footer">
          <div>
            <strong>SMART GRAND PRIX</strong> · Independent Motorsport Platform · Rwanda
            <p className="sgp-footer-boundary">
              Independent ecosystem platform. No implied endorsement, partnership, or official
              affiliation with FIA, Formula 1, Rwanda Government, or RISE Motordrome without an
              explicit agreement.
            </p>
          </div>
          <div style={{ display: "flex", gap: "18px", alignItems: "center" }}>
            <button
              type="button"
              className="sgp-nav-link"
              onClick={() => setActiveTab("directory")}
            >
              Directory
            </button>
            <button
              type="button"
              className="sgp-nav-link"
              onClick={() => setActiveTab("intelligence")}
            >
              Intelligence
            </button>
            <button
              type="button"
              className="sgp-nav-link"
              onClick={() => setActiveTab("opportunities")}
            >
              Credentials
            </button>
            <button
              type="button"
              className="sgp-nav-link"
              onClick={() => setActiveTab("workspace")}
            >
              Workspace
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
