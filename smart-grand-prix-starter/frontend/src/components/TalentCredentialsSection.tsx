import { useEffect, useState } from "react";
import { Award, CheckCircle2, Download, Link2, Search, ShieldCheck } from "lucide-react";
import { apiDownload, apiRequest } from "../lib/api";
import { formatDate, truncateHash } from "../lib/formatters";
import type { ChainVerificationResult, CredentialItem, OpportunityItem } from "../types";

interface TalentCredentialsSectionProps {
  token: string | null;
  onRequireAuth: () => void;
  onDataChanged: () => void;
}

export function TalentCredentialsSection({
  token,
  onRequireAuth,
  onDataChanged,
}: TalentCredentialsSectionProps) {
  const [opportunities, setOpportunities] = useState<OpportunityItem[]>([]);
  const [credentials, setCredentials] = useState<CredentialItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("ALL");

  // Application drawer state
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [coverMessage, setCoverMessage] = useState("");
  const [applyBusy, setApplyBusy] = useState(false);
  const [applyFeedback, setApplyFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Credential hash & chain verification state
  const [verifyQuery, setVerifyQuery] = useState("");
  const [verifyResult, setVerifyResult] = useState<{
    verified: boolean;
    credential?: CredentialItem;
    chain?: ChainVerificationResult;
    error?: string;
  } | null>(null);
  const [verifyBusy, setVerifyBusy] = useState(false);

  async function loadData() {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      if (typeFilter !== "ALL") params.set("type", typeFilter);

      const [oppRes, credRes] = await Promise.all([
        apiRequest<{ opportunities: OpportunityItem[] }>(
          `/api/talent/opportunities?${params.toString()}`,
          { token },
        ),
        apiRequest<{ credentials: CredentialItem[] }>("/api/talent/credentials"),
      ]);

      setOpportunities(oppRes.opportunities);
      setCredentials(credRes.credentials);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load talent data");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadData();
  }, [query, typeFilter, token]);

  async function handleSubmitApplication(e: React.FormEvent, opportunityId: string) {
    e.preventDefault();
    setApplyFeedback(null);

    if (!token) {
      onRequireAuth();
      return;
    }
    if (coverMessage.trim().length < 10) {
      setApplyFeedback({
        type: "error",
        text: "Please include at least 10 characters explaining your relevant experience.",
      });
      return;
    }

    setApplyBusy(true);
    try {
      await apiRequest(`/api/talent/opportunities/${opportunityId}/apply`, {
        method: "POST",
        token,
        body: { coverMessage: coverMessage.trim() },
      });
      setCoverMessage("");
      setApplyingId(null);
      setApplyFeedback({
        type: "success",
        text: "Application submitted. Track status anytime in your Workspace.",
      });
      await loadData();
      onDataChanged();
    } catch (err) {
      setApplyFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to submit application",
      });
    } finally {
      setApplyBusy(false);
    }
  }

  async function runVerification(inputQuery: string) {
    const trimmed = inputQuery.trim();
    if (!trimmed) {
      setVerifyResult({
        verified: false,
        error: "Enter a credential ID (e.g. cred-1) or SHA-256 content hash.",
      });
      return;
    }

    setVerifyBusy(true);
    try {
      const res = await apiRequest<{ verified: boolean; credential: CredentialItem }>(
        `/api/talent/credentials/verify?q=${encodeURIComponent(trimmed)}`,
      );
      const chainRes = await apiRequest<{ verification: ChainVerificationResult }>(
        `/api/talent/credentials/${res.credential.id}/verify-chain`,
        { method: "POST" },
      ).catch(() => null);

      setVerifyResult({
        verified: res.verified,
        credential: res.credential,
        chain: chainRes?.verification,
      });
    } catch (err) {
      setVerifyResult({
        verified: false,
        error: err instanceof Error ? err.message : "Credential verification failed",
      });
    } finally {
      setVerifyBusy(false);
    }
  }

  async function handleDownloadCredentialFile(cred: CredentialItem) {
    if (!token) {
      onRequireAuth();
      return;
    }
    try {
      await apiDownload(
        `/api/files/credentials/${cred.id}`,
        cred.privateFileName ?? `${cred.id}.pdf`,
        token,
      );
    } catch (err) {
      setVerifyResult({
        verified: false,
        error: err instanceof Error ? err.message : "Authorized certificate download failed",
      });
    }
  }

  return (
    <section className="sgp-section" aria-labelledby="talent-heading">
      <div>
        <p className="sgp-kicker">Talent &amp; Credential Pathways</p>
        <h1 id="talent-heading" className="sgp-section-title">
          Motorsport jobs, internships, training &amp; verified credentials.
        </h1>
        <p className="sgp-lead" style={{ marginBottom: "28px" }}>
          Connect with Rwandan motorsport teams and technical workshops, or verify SHA-256
          credential proofs anchored by authorized issuers—without exposing personal data on
          public ledgers.
        </p>
      </div>

      <div className="sgp-toolbar">
        <div className="sgp-filter-row">
          <div className="sgp-field" style={{ minWidth: "240px", flex: "1" }}>
            <label className="sgp-label" htmlFor="opp-search">
              Search roles, organizations, or districts
            </label>
            <div style={{ position: "relative" }}>
              <input
                id="opp-search"
                className="sgp-input"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search mechanic, telemetry, marshal, Kigali..."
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

          <div className="sgp-field">
            <span className="sgp-label">Opportunity Type</span>
            <div className="sgp-segmented" role="tablist" aria-label="Filter opportunities by type">
              {["ALL", "JOB", "INTERNSHIP", "TRAINING"].map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`sgp-seg-btn ${typeFilter === t ? "is-active" : ""}`}
                  onClick={() => setTypeFilter(t)}
                >
                  {t === "ALL"
                    ? "All"
                    : t === "JOB"
                      ? "Jobs"
                      : t === "INTERNSHIP"
                        ? "Internships"
                        : "Training"}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {applyFeedback && (
        <div
          className={`sgp-alert ${
            applyFeedback.type === "success" ? "sgp-alert-success" : "sgp-alert-error"
          }`}
          style={{ marginBottom: "18px" }}
        >
          {applyFeedback.text}
        </div>
      )}

      {error && <div className="sgp-alert sgp-alert-error">{error}</div>}

      <div className="sgp-grid-2" style={{ marginBottom: "48px" }}>
        {loading ? (
          <div className="sgp-surface">Loading opportunities...</div>
        ) : opportunities.length === 0 ? (
          <div className="sgp-surface">
            <p style={{ margin: "0 0 12px", color: "var(--text-secondary)" }}>
              No published opportunities match your current search.
            </p>
            <button
              type="button"
              className="sgp-btn sgp-btn-secondary sgp-btn-sm"
              onClick={() => {
                setQuery("");
                setTypeFilter("ALL");
              }}
            >
              Reset Opportunity Filters
            </button>
          </div>
        ) : (
          opportunities.map((opp) => {
            const isApplying = applyingId === opp.id;
            return (
              <article key={opp.id} className="sgp-surface">
                <div className="sgp-meta-line" style={{ marginBottom: "8px" }}>
                  <span style={{ color: "var(--accent-gold)", fontWeight: 600 }}>{opp.type}</span>
                  <span aria-hidden="true">·</span>
                  <span>{opp.location ?? "Rwanda"}</span>
                  <span aria-hidden="true">·</span>
                  <span className="sgp-tabular">Deadline {formatDate(opp.deadline)}</span>
                </div>
                <h2 style={{ fontFamily: "var(--font-display)", fontSize: "20px", margin: "0 0 6px" }}>
                  {opp.title}
                </h2>
                <div style={{ fontSize: "13px", color: "var(--text-muted)", marginBottom: "10px" }}>
                  {opp.organizationName}
                </div>
                <p style={{ color: "var(--text-secondary)", fontSize: "14px", margin: "0 0 16px" }}>
                  {opp.description}
                </p>

                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "12px",
                  }}
                >
                  <span className="sgp-meta-line sgp-tabular">
                    {opp.applicationCount} applications submitted
                  </span>
                  {opp.hasApplied ? (
                    <span
                      className="sgp-status-text sgp-status-verified"
                      style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "13px" }}
                    >
                      <CheckCircle2 size={15} aria-hidden="true" />
                      Applied ({opp.myApplicationStatus})
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="sgp-btn sgp-btn-primary sgp-btn-sm"
                      onClick={() => {
                        if (!token) {
                          onRequireAuth();
                        } else {
                          setApplyingId(isApplying ? null : opp.id);
                          setApplyFeedback(null);
                        }
                      }}
                    >
                      {isApplying ? "Cancel" : "Apply Now"}
                    </button>
                  )}
                </div>

                {isApplying && (
                  <form
                    onSubmit={(e) => handleSubmitApplication(e, opp.id)}
                    style={{
                      marginTop: "16px",
                      paddingTop: "14px",
                      borderTop: "1px solid var(--border-hairline)",
                    }}
                  >
                    <div className="sgp-field">
                      <label className="sgp-label" htmlFor={`apply-note-${opp.id}`}>
                        Application Note &amp; Relevant Experience
                      </label>
                      <textarea
                        id={`apply-note-${opp.id}`}
                        className="sgp-textarea"
                        value={coverMessage}
                        onChange={(e) => setCoverMessage(e.target.value)}
                        placeholder="Summarize your mechanical, telemetry, or trackside experience..."
                        required
                      />
                    </div>
                    <div style={{ marginTop: "12px" }}>
                      <button type="submit" className="sgp-btn sgp-btn-primary sgp-btn-sm" disabled={applyBusy}>
                        {applyBusy ? "Submitting..." : "Submit Application"}
                      </button>
                    </div>
                  </form>
                )}
              </article>
            );
          })
        )}
      </div>

      <hr className="sgp-divider" />

      <div style={{ paddingTop: "40px" }}>
        <p className="sgp-kicker">Credential Integrity Registry</p>
        <h2 className="sgp-section-title">Verify professional &amp; training credentials.</h2>
        <p className="sgp-lead" style={{ marginBottom: "24px" }}>
          Verify credentials issued by authorized Rwandan motorsport bodies using either a
          credential ID or its SHA-256 content hash. Only cryptographic proof hashes—never personal
          documents—are stored in proof records.
        </p>

        <div className="sgp-split-layout">
          <div className="sgp-surface">
            <h3 style={{ fontFamily: "var(--font-display)", fontSize: "18px", margin: "0 0 14px" }}>
              Issued Credentials ({credentials.length})
            </h3>
            <div className="sgp-table-wrap">
              <table className="sgp-table">
                <thead>
                  <tr>
                    <th>Credential &amp; Holder</th>
                    <th>Issuer</th>
                    <th>Status</th>
                    <th>Proof Hash</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {credentials.map((cred) => (
                    <tr key={cred.id}>
                      <td>
                        <div style={{ fontWeight: 600, color: "var(--text-primary)" }}>
                          {cred.title}
                        </div>
                        <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                          {cred.holderName} · Issued {formatDate(cred.issuedAt)}
                        </div>
                      </td>
                      <td>{cred.issuerName}</td>
                      <td>
                        <span
                          className={`sgp-status-text ${
                            cred.status === "ISSUED"
                              ? "sgp-status-verified"
                              : "sgp-status-danger"
                          }`}
                        >
                          {cred.status}
                        </span>
                      </td>
                      <td className="sgp-mono" style={{ fontSize: "12px" }}>
                        {truncateHash(cred.proof?.contentHash, 8)}
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                          <button
                            type="button"
                            className="sgp-btn sgp-btn-ghost sgp-btn-sm"
                            onClick={() => {
                              const hash = cred.proof?.contentHash ?? cred.id;
                              setVerifyQuery(hash);
                              void runVerification(hash);
                            }}
                          >
                            Verify Proof
                          </button>
                          {cred.hasPrivateFile && (
                            <button
                              type="button"
                              className="sgp-btn sgp-btn-secondary sgp-btn-sm"
                              onClick={() => void handleDownloadCredentialFile(cred)}
                            >
                              <Download size={13} aria-hidden="true" />
                              Private PDF
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <aside className="sgp-surface" aria-label="Credential proof verifier">
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "10px" }}>
              <Award size={18} aria-hidden="true" style={{ color: "var(--accent-gold)" }} />
              <h3 style={{ fontFamily: "var(--font-display)", fontSize: "18px", margin: 0 }}>
                Instant Proof &amp; Chain Lookup
              </h3>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runVerification(verifyQuery);
              }}
              style={{ display: "flex", flexDirection: "column", gap: "12px" }}
            >
              <div className="sgp-field">
                <label className="sgp-label" htmlFor="cred-verify-input">
                  Credential ID or SHA-256 Content Hash
                </label>
                <input
                  id="cred-verify-input"
                  className="sgp-input sgp-mono"
                  value={verifyQuery}
                  onChange={(e) => setVerifyQuery(e.target.value)}
                  placeholder="cred-1 or SHA-256 hex digest..."
                />
              </div>
              <button type="submit" className="sgp-btn sgp-btn-primary" disabled={verifyBusy}>
                <ShieldCheck size={16} aria-hidden="true" />
                {verifyBusy ? "Checking..." : "Verify Proof & Anchor"}
              </button>
            </form>

            {verifyResult && (
              <div
                className={`sgp-alert ${
                  verifyResult.verified ? "sgp-alert-success" : "sgp-alert-error"
                }`}
                style={{ marginTop: "16px" }}
              >
                {verifyResult.credential ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                    <div style={{ fontWeight: 700 }}>
                      {verifyResult.verified
                        ? "Valid Issued Credential"
                        : `Credential Status: ${verifyResult.credential.status}`}
                    </div>
                    <div style={{ fontSize: "13px" }}>
                      <strong>{verifyResult.credential.title}</strong>
                    </div>
                    <div style={{ fontSize: "13px" }}>
                      Holder: {verifyResult.credential.holderName}
                    </div>
                    <div style={{ fontSize: "13px" }}>
                      Issuer: {verifyResult.credential.issuerName}
                    </div>
                    {verifyResult.credential.proof && (
                      <div className="sgp-mono" style={{ fontSize: "11px", wordBreak: "break-all" }}>
                        Network: {verifyResult.credential.proof.network}
                        <br />
                        SHA-256: {verifyResult.credential.proof.contentHash}
                        {verifyResult.credential.proof.transactionHash && (
                          <>
                            <br />
                            Tx: {truncateHash(verifyResult.credential.proof.transactionHash, 10)}
                          </>
                        )}
                      </div>
                    )}
                    {verifyResult.chain && (
                      <div
                        style={{
                          marginTop: "6px",
                          paddingTop: "8px",
                          borderTop: "1px solid var(--border-hairline)",
                          fontSize: "12px",
                          display: "flex",
                          alignItems: "flex-start",
                          gap: "6px",
                        }}
                      >
                        <Link2 size={14} aria-hidden="true" style={{ flexShrink: 0, marginTop: "2px" }} />
                        <span>
                          <strong>{verifyResult.chain.anchorMode}:</strong> {verifyResult.chain.note}
                        </span>
                      </div>
                    )}
                  </div>
                ) : (
                  <span>{verifyResult.error}</span>
                )}
              </div>
            )}
          </aside>
        </div>
      </div>
    </section>
  );
}
