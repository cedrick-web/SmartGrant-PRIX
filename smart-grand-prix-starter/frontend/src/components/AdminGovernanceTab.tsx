import { useState } from "react";
import { Check, Database, Download, FileText, Shield, ShieldAlert, Upload } from "lucide-react";
import { apiDownload, apiRequest, apiUpload } from "../lib/api";
import { formatDate } from "../lib/formatters";
import type {
  ApplicationItem,
  AuditLogItem,
  BusinessDocumentItem,
  BusinessItem,
  BusinessStatus,
  CredentialItem,
  OpportunityType,
  OrganizationItem,
  PublicUser,
  ReleaseGateReport,
  RoleName,
} from "../types";

interface AdminGovernanceTabProps {
  token: string;
  isAdmin: boolean;
  organizations: OrganizationItem[];
  adminBusinesses: BusinessItem[];
  businessDocuments: BusinessDocumentItem[];
  adminUsers: PublicUser[];
  adminApplications: ApplicationItem[];
  issuerCredentials: CredentialItem[];
  auditLogs: AuditLogItem[];
  releaseGate: ReleaseGateReport | null;
  onRefresh: () => Promise<void>;
  onDataChanged: () => void;
  onNotice: (notice: { type: "success" | "error"; text: string }) => void;
}

export function AdminGovernanceTab({
  token,
  isAdmin,
  organizations,
  adminBusinesses,
  businessDocuments,
  adminUsers,
  adminApplications,
  issuerCredentials,
  auditLogs,
  releaseGate,
  onRefresh,
  onDataChanged,
  onNotice,
}: AdminGovernanceTabProps) {
  const [credHolder, setCredHolder] = useState("");
  const [credTitle, setCredTitle] = useState("");
  const [credIssuerId, setCredIssuerId] = useState(organizations[0]?.id ?? "org-rmtf");
  const [credNetwork, setCredNetwork] = useState<"hash-only-registry" | "polygon-amoy-testnet">(
    "hash-only-registry",
  );

  const [artTitle, setArtTitle] = useState("");
  const [artTopic, setArtTopic] = useState("Infrastructure");
  const [artOrgId, setArtOrgId] = useState(organizations[0]?.id ?? "org-rmtf");
  const [artSummary, setArtSummary] = useState("");
  const [artBody, setArtBody] = useState("");
  const [artSourceTitle, setArtSourceTitle] = useState("");
  const [artSourceUrl, setArtSourceUrl] = useState("");

  const [oppTitle, setOppTitle] = useState("");
  const [oppType, setOppType] = useState<OpportunityType>("JOB");
  const [oppOrg, setOppOrg] = useState("");
  const [oppLocation, setOppLocation] = useState("Gasabo, Kigali");
  const [oppDesc, setOppDesc] = useState("");

  const [probeBusy, setProbeBusy] = useState(false);

  async function handleProbeMysql() {
    setProbeBusy(true);
    try {
      const res = await apiRequest<{ probe: { connected: boolean; error: string | null } }>(
        "/api/admin/db/probe",
        { method: "POST", token },
      );
      onNotice({
        type: res.probe.connected ? "success" : "error",
        text: res.probe.connected
          ? "MySQL 8 Prisma connection verified cleanly."
          : `MySQL probe: ${res.probe.error ?? "Not connected (using atomic file persistence)"}`,
      });
      await onRefresh();
    } catch (err) {
      onNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to probe MySQL",
      });
    } finally {
      setProbeBusy(false);
    }
  }

  async function handleDownloadBackup() {
    try {
      await apiDownload("/api/admin/backup", "smart-grand-prix-backup.json", token);
      onNotice({ type: "success", text: "Platform JSON backup snapshot downloaded cleanly." });
      await onRefresh();
    } catch (err) {
      onNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Backup download failed",
      });
    }
  }

  async function handleBusinessStatus(businessId: string, status: BusinessStatus) {
    try {
      await apiRequest(`/api/admin/businesses/${businessId}/status`, {
        method: "PATCH",
        token,
        body: { status },
      });
      onNotice({ type: "success", text: `Business status updated to ${status}.` });
      await onRefresh();
      onDataChanged();
    } catch (err) {
      onNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to update business status",
      });
    }
  }

  async function handleToggleRole(user: PublicUser, role: RoleName) {
    const has = user.roles.includes(role);
    const nextRoles = has ? user.roles.filter((r) => r !== role) : [...user.roles, role];
    if (nextRoles.length === 0) return;

    try {
      await apiRequest(`/api/admin/users/${user.id}/roles`, {
        method: "PATCH",
        token,
        body: { roles: nextRoles },
      });
      await onRefresh();
    } catch (err) {
      onNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to update user roles",
      });
    }
  }

  async function handleIssueCredential(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await apiRequest<{ credential: { id: string } }>("/api/talent/credentials", {
        method: "POST",
        token,
        body: {
          holderName: credHolder.trim(),
          issuerId: credIssuerId || organizations[0]?.id,
          title: credTitle.trim(),
          network: credNetwork,
        },
      });
      setCredHolder("");
      setCredTitle("");
      onNotice({
        type: "success",
        text: `Credential ${res.credential.id} issued with proof digest.`,
      });
      await onRefresh();
      onDataChanged();
    } catch (err) {
      onNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to issue credential",
      });
    }
  }

  async function handleUploadCredentialDoc(credId: string, file: File) {
    const form = new FormData();
    form.set("file", file);
    try {
      await apiUpload(`/api/talent/credentials/${credId}/document`, form, token);
      onNotice({ type: "success", text: `Private artifact attached to credential ${credId}.` });
      await onRefresh();
      onDataChanged();
    } catch (err) {
      onNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Credential file upload failed",
      });
    }
  }

  async function handleToggleCredentialStatus(cred: CredentialItem) {
    const nextStatus = cred.status === "ISSUED" ? "REVOKED" : "ISSUED";
    try {
      await apiRequest(`/api/talent/credentials/${cred.id}/status`, {
        method: "PATCH",
        token,
        body: { status: nextStatus },
      });
      onNotice({
        type: "success",
        text: `Credential ${cred.id} status updated to ${nextStatus}.`,
      });
      await onRefresh();
      onDataChanged();
    } catch (err) {
      onNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to update credential status",
      });
    }
  }

  async function handlePublishArticle(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest("/api/intelligence/articles", {
        method: "POST",
        token,
        body: {
          title: artTitle.trim(),
          topic: artTopic.trim(),
          organizationId: artOrgId || undefined,
          summary: artSummary.trim(),
          body: artBody.trim(),
          sources: [
            {
              title: artSourceTitle.trim(),
              url: artSourceUrl.trim(),
              publisher: organizations.find((o) => o.id === artOrgId)?.name ?? "Primary Source",
            },
          ],
        },
      });
      setArtTitle("");
      setArtSummary("");
      setArtBody("");
      setArtSourceTitle("");
      setArtSourceUrl("");
      onNotice({ type: "success", text: "Sourced intelligence brief published." });
      await onRefresh();
      onDataChanged();
    } catch (err) {
      onNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to publish intelligence brief",
      });
    }
  }

  async function handlePublishOpportunity(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest("/api/talent/opportunities", {
        method: "POST",
        token,
        body: {
          title: oppTitle.trim(),
          type: oppType,
          organizationName: oppOrg.trim(),
          location: oppLocation.trim(),
          description: oppDesc.trim(),
        },
      });
      setOppTitle("");
      setOppOrg("");
      setOppDesc("");
      onNotice({ type: "success", text: "Opportunity published to Talent board." });
      await onRefresh();
      onDataChanged();
    } catch (err) {
      onNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to publish opportunity",
      });
    }
  }

  async function handleApplicationStatus(
    appId: string,
    status: "SHORTLISTED" | "ACCEPTED" | "DECLINED",
  ) {
    try {
      await apiRequest(`/api/talent/applications/${appId}/status`, {
        method: "PATCH",
        token,
        body: { status },
      });
      onNotice({ type: "success", text: `Application marked ${status}.` });
      await onRefresh();
    } catch (err) {
      onNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to update application status",
      });
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
      {isAdmin && releaseGate && (
        <div className="sgp-surface">
          <div className="sgp-toolbar" style={{ marginBottom: "14px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <ShieldAlert size={18} aria-hidden="true" style={{ color: "var(--accent-gold)" }} />
              <h2 style={{ fontFamily: "var(--font-display)", fontSize: "19px", margin: 0 }}>
                Release Gate, Storage Engine &amp; Backup
              </h2>
            </div>
            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
              <button
                type="button"
                className="sgp-btn sgp-btn-secondary sgp-btn-sm"
                onClick={handleProbeMysql}
                disabled={probeBusy}
              >
                <Database size={14} aria-hidden="true" />
                {probeBusy ? "Probing MySQL..." : "Probe MySQL Connection"}
              </button>
              <button
                type="button"
                className="sgp-btn sgp-btn-primary sgp-btn-sm"
                onClick={handleDownloadBackup}
              >
                <Download size={14} aria-hidden="true" />
                Export Platform Backup (.json)
              </button>
            </div>
          </div>

          <div className="sgp-grid-2">
            {releaseGate.checks.map((chk) => (
              <div
                key={chk.id}
                style={{
                  padding: "12px 14px",
                  borderRadius: "8px",
                  border: "1px solid var(--border-hairline)",
                  background: "var(--bg-surface-alt)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "8px",
                    marginBottom: "4px",
                  }}
                >
                  <strong style={{ fontSize: "13px" }}>{chk.label}</strong>
                  <span
                    className={`sgp-status-text ${
                      chk.status === "PASS"
                        ? "sgp-status-verified"
                        : chk.status === "ATTENTION"
                          ? "sgp-status-danger"
                          : "sgp-status-pending"
                    }`}
                    style={{ fontSize: "12px" }}
                  >
                    {chk.status}
                  </span>
                </div>
                <p style={{ margin: 0, fontSize: "12px", color: "var(--text-secondary)" }}>
                  {chk.detail}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {isAdmin && (
        <div className="sgp-surface">
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "14px" }}>
            <Shield size={18} aria-hidden="true" style={{ color: "var(--accent-gold)" }} />
            <h2 style={{ fontFamily: "var(--font-display)", fontSize: "19px", margin: 0 }}>
              Business Verification Queue ({adminBusinesses.length})
            </h2>
          </div>
          <div className="sgp-table-wrap">
            <table className="sgp-table">
              <thead>
                <tr>
                  <th>Business</th>
                  <th>Private Docs</th>
                  <th>Status</th>
                  <th>Moderation Actions</th>
                </tr>
              </thead>
              <tbody>
                {adminBusinesses.map((biz) => {
                  const docs = businessDocuments.filter((d) => d.businessId === biz.id);
                  return (
                    <tr key={biz.id}>
                      <td>
                        <div style={{ fontWeight: 600, color: "var(--text-primary)" }}>
                          {biz.name}
                        </div>
                        <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                          {biz.district ?? "Rwanda"} · {biz.categories.join(" / ")}
                        </div>
                      </td>
                      <td>
                        {docs.length === 0 ? (
                          <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                            No files attached
                          </span>
                        ) : (
                          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                            {docs.map((doc) => (
                              <button
                                key={doc.id}
                                type="button"
                                className="sgp-btn sgp-btn-ghost sgp-btn-sm"
                                style={{ justifyContent: "flex-start" }}
                                onClick={() =>
                                  void apiDownload(
                                    `/api/files/business-documents/${doc.id}`,
                                    doc.originalName,
                                    token,
                                  )
                                }
                              >
                                <FileText size={13} aria-hidden="true" />
                                {doc.documentType}
                              </button>
                            ))}
                          </div>
                        )}
                      </td>
                      <td>
                        <span
                          className={`sgp-status-text ${
                            biz.status === "VERIFIED"
                              ? "sgp-status-verified"
                              : biz.status === "PENDING_REVIEW"
                                ? "sgp-status-pending"
                                : "sgp-status-danger"
                          }`}
                        >
                          {biz.status}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                          {biz.status !== "VERIFIED" && (
                            <button
                              type="button"
                              className="sgp-btn sgp-btn-primary sgp-btn-sm"
                              onClick={() => handleBusinessStatus(biz.id, "VERIFIED")}
                            >
                              <Check size={14} aria-hidden="true" />
                              Approve
                            </button>
                          )}
                          {biz.status === "PENDING_REVIEW" && (
                            <button
                              type="button"
                              className="sgp-btn sgp-btn-ghost sgp-btn-sm"
                              onClick={() => handleBusinessStatus(biz.id, "REJECTED")}
                            >
                              Reject
                            </button>
                          )}
                          {biz.status === "VERIFIED" && (
                            <button
                              type="button"
                              className="sgp-btn sgp-btn-ghost sgp-btn-sm"
                              onClick={() => handleBusinessStatus(biz.id, "SUSPENDED")}
                            >
                              Suspend
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="sgp-grid-2">
        <form className="sgp-surface" onSubmit={handleIssueCredential}>
          <h2 style={{ fontFamily: "var(--font-display)", fontSize: "18px", margin: "0 0 14px" }}>
            Issue SHA-256 / Testnet Credential
          </h2>
          <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            <div className="sgp-field">
              <label className="sgp-label" htmlFor="cred-holder">
                Holder Full Name
              </label>
              <input
                id="cred-holder"
                className="sgp-input"
                value={credHolder}
                onChange={(e) => setCredHolder(e.target.value)}
                placeholder="e.g. Patrick Tuyishime"
                required
              />
            </div>
            <div className="sgp-field">
              <label className="sgp-label" htmlFor="cred-title">
                Credential Title
              </label>
              <input
                id="cred-title"
                className="sgp-input"
                value={credTitle}
                onChange={(e) => setCredTitle(e.target.value)}
                placeholder="e.g. Rally Scrutineering Steward Certificate"
                required
              />
            </div>
            <div className="sgp-field">
              <label className="sgp-label" htmlFor="cred-issuer">
                Authorized Issuing Organization
              </label>
              <select
                id="cred-issuer"
                className="sgp-select"
                value={credIssuerId}
                onChange={(e) => setCredIssuerId(e.target.value)}
              >
                {organizations.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="sgp-field">
              <label className="sgp-label" htmlFor="cred-net">
                Proof Anchoring Mode
              </label>
              <select
                id="cred-net"
                className="sgp-select"
                value={credNetwork}
                onChange={(e) =>
                  setCredNetwork(e.target.value as "hash-only-registry" | "polygon-amoy-testnet")
                }
              >
                <option value="hash-only-registry">Hash-Only Off-Chain Registry</option>
                <option value="polygon-amoy-testnet">Polygon Amoy Testnet Proof</option>
              </select>
            </div>
            <button type="submit" className="sgp-btn sgp-btn-primary">
              Issue Credential Proof
            </button>
          </div>
        </form>

        {isAdmin && (
          <form className="sgp-surface" onSubmit={handlePublishArticle}>
            <h2 style={{ fontFamily: "var(--font-display)", fontSize: "18px", margin: "0 0 14px" }}>
              Publish Sourced Intelligence Brief
            </h2>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <div className="sgp-field">
                <label className="sgp-label" htmlFor="art-title">
                  Headline
                </label>
                <input
                  id="art-title"
                  className="sgp-input"
                  value={artTitle}
                  onChange={(e) => setArtTitle(e.target.value)}
                  required
                />
              </div>
              <div className="sgp-grid-2">
                <div className="sgp-field">
                  <label className="sgp-label" htmlFor="art-topic">
                    Topic
                  </label>
                  <input
                    id="art-topic"
                    className="sgp-input"
                    value={artTopic}
                    onChange={(e) => setArtTopic(e.target.value)}
                    required
                  />
                </div>
                <div className="sgp-field">
                  <label className="sgp-label" htmlFor="art-org">
                    Organization
                  </label>
                  <select
                    id="art-org"
                    className="sgp-select"
                    value={artOrgId}
                    onChange={(e) => setArtOrgId(e.target.value)}
                  >
                    {organizations.map((org) => (
                      <option key={org.id} value={org.id}>
                        {org.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="sgp-field">
                <label className="sgp-label" htmlFor="art-summary">
                  Executive Summary (min 20 chars)
                </label>
                <input
                  id="art-summary"
                  className="sgp-input"
                  value={artSummary}
                  onChange={(e) => setArtSummary(e.target.value)}
                  required
                />
              </div>
              <div className="sgp-field">
                <label className="sgp-label" htmlFor="art-body">
                  Brief Body (min 50 chars)
                </label>
                <textarea
                  id="art-body"
                  className="sgp-textarea"
                  value={artBody}
                  onChange={(e) => setArtBody(e.target.value)}
                  required
                />
              </div>
              <div className="sgp-grid-2">
                <div className="sgp-field">
                  <label className="sgp-label" htmlFor="art-src-title">
                    Primary Source Title
                  </label>
                  <input
                    id="art-src-title"
                    className="sgp-input"
                    value={artSourceTitle}
                    onChange={(e) => setArtSourceTitle(e.target.value)}
                    required
                  />
                </div>
                <div className="sgp-field">
                  <label className="sgp-label" htmlFor="art-src-url">
                    Primary Source URL (https://)
                  </label>
                  <input
                    id="art-src-url"
                    type="url"
                    className="sgp-input"
                    value={artSourceUrl}
                    onChange={(e) => setArtSourceUrl(e.target.value)}
                    placeholder="https://..."
                    required
                  />
                </div>
              </div>
              <button type="submit" className="sgp-btn sgp-btn-primary">
                Publish Brief
              </button>
            </div>
          </form>
        )}
      </div>

      {isAdmin && (
        <div className="sgp-grid-2">
          <div className="sgp-surface">
            <h2 style={{ fontFamily: "var(--font-display)", fontSize: "18px", margin: "0 0 12px" }}>
              RBAC User &amp; Role Management ({adminUsers.length})
            </h2>
            <div className="sgp-table-wrap">
              <table className="sgp-table">
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Roles</th>
                  </tr>
                </thead>
                <tbody>
                  {adminUsers.map((u) => (
                    <tr key={u.id}>
                      <td>
                        <div style={{ fontWeight: 600, color: "var(--text-primary)" }}>
                          {u.fullName}
                        </div>
                        <div style={{ fontSize: "12px" }}>{u.email}</div>
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                          {(["MEMBER", "BUSINESS_OWNER", "ISSUER", "ADMIN"] as RoleName[]).map(
                            (role) => {
                              const active = u.roles.includes(role);
                              return (
                                <button
                                  key={role}
                                  type="button"
                                  className={`sgp-seg-btn ${active ? "is-active" : ""}`}
                                  style={{
                                    border: "1px solid var(--border-hairline)",
                                    fontSize: "12px",
                                    padding: "4px 10px",
                                    minHeight: "30px",
                                  }}
                                  onClick={() => handleToggleRole(u, role)}
                                >
                                  {role}
                                </button>
                              );
                            },
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="sgp-surface">
            <h2 style={{ fontFamily: "var(--font-display)", fontSize: "18px", margin: "0 0 12px" }}>
              Audit Log Trail ({auditLogs.length})
            </h2>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px", maxHeight: "360px", overflowY: "auto" }}>
              {auditLogs.map((log) => (
                <div
                  key={log.id}
                  style={{
                    paddingTop: "10px",
                    borderTop: "1px solid var(--border-hairline)",
                    fontSize: "13px",
                  }}
                >
                  <div style={{ fontWeight: 600, color: "var(--text-primary)" }}>
                    {log.action}
                  </div>
                  <div className="sgp-meta-line">
                    <span>{log.entityType}</span>
                    <span aria-hidden="true">·</span>
                    <span className="sgp-mono">{log.entityId}</span>
                    <span aria-hidden="true">·</span>
                    <span>{log.actorEmail ?? "system"}</span>
                    <span aria-hidden="true">·</span>
                    <span className="sgp-tabular">{formatDate(log.createdAt)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="sgp-grid-2">
        <div className="sgp-surface">
          <h2 style={{ fontFamily: "var(--font-display)", fontSize: "18px", margin: "0 0 12px" }}>
            Credential Issuance &amp; Private Certificates ({issuerCredentials.length})
          </h2>
          <div className="sgp-table-wrap">
            <table className="sgp-table">
              <thead>
                <tr>
                  <th>Credential</th>
                  <th>Status</th>
                  <th>Private Artifact &amp; Actions</th>
                </tr>
              </thead>
              <tbody>
                {issuerCredentials.map((cred) => (
                  <tr key={cred.id}>
                    <td>
                      <div style={{ fontWeight: 600, color: "var(--text-primary)" }}>
                        {cred.title}
                      </div>
                      <div style={{ fontSize: "12px" }}>{cred.holderName}</div>
                    </td>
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
                    <td>
                      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                        <label
                          className="sgp-btn sgp-btn-ghost sgp-btn-sm"
                          style={{ cursor: "pointer" }}
                        >
                          <Upload size={13} aria-hidden="true" />
                          {cred.hasPrivateFile ? "Replace File" : "Attach File"}
                          <input
                            type="file"
                            accept=".pdf,.png,.jpg,.jpeg,.txt"
                            style={{ display: "none" }}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) void handleUploadCredentialDoc(cred.id, file);
                              e.target.value = "";
                            }}
                          />
                        </label>
                        {cred.hasPrivateFile && (
                          <button
                            type="button"
                            className="sgp-btn sgp-btn-secondary sgp-btn-sm"
                            onClick={() =>
                              void apiDownload(
                                `/api/files/credentials/${cred.id}`,
                                cred.privateFileName ?? `${cred.id}.pdf`,
                                token,
                              )
                            }
                          >
                            <Download size={13} aria-hidden="true" />
                            PDF
                          </button>
                        )}
                        <button
                          type="button"
                          className="sgp-btn sgp-btn-ghost sgp-btn-sm"
                          onClick={() => handleToggleCredentialStatus(cred)}
                        >
                          {cred.status === "ISSUED" ? "Revoke" : "Re-issue"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {isAdmin && (
          <form className="sgp-surface" onSubmit={handlePublishOpportunity}>
            <h2 style={{ fontFamily: "var(--font-display)", fontSize: "18px", margin: "0 0 12px" }}>
              Publish Job, Internship or Training
            </h2>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <div className="sgp-field">
                <label className="sgp-label" htmlFor="new-opp-title">
                  Opportunity Title
                </label>
                <input
                  id="new-opp-title"
                  className="sgp-input"
                  value={oppTitle}
                  onChange={(e) => setOppTitle(e.target.value)}
                  required
                />
              </div>
              <div className="sgp-grid-2">
                <div className="sgp-field">
                  <label className="sgp-label" htmlFor="new-opp-type">
                    Type
                  </label>
                  <select
                    id="new-opp-type"
                    className="sgp-select"
                    value={oppType}
                    onChange={(e) => setOppType(e.target.value as OpportunityType)}
                  >
                    <option value="JOB">JOB</option>
                    <option value="INTERNSHIP">INTERNSHIP</option>
                    <option value="TRAINING">TRAINING</option>
                  </select>
                </div>
                <div className="sgp-field">
                  <label className="sgp-label" htmlFor="new-opp-loc">
                    Location
                  </label>
                  <input
                    id="new-opp-loc"
                    className="sgp-input"
                    value={oppLocation}
                    onChange={(e) => setOppLocation(e.target.value)}
                  />
                </div>
              </div>
              <div className="sgp-field">
                <label className="sgp-label" htmlFor="new-opp-org">
                  Organization Name
                </label>
                <input
                  id="new-opp-org"
                  className="sgp-input"
                  value={oppOrg}
                  onChange={(e) => setOppOrg(e.target.value)}
                  required
                />
              </div>
              <div className="sgp-field">
                <label className="sgp-label" htmlFor="new-opp-desc">
                  Role Description (min 20 chars)
                </label>
                <textarea
                  id="new-opp-desc"
                  className="sgp-textarea"
                  value={oppDesc}
                  onChange={(e) => setOppDesc(e.target.value)}
                  required
                />
              </div>
              <button type="submit" className="sgp-btn sgp-btn-primary">
                Publish Opportunity
              </button>
            </div>
          </form>
        )}
      </div>

      {isAdmin && adminApplications.length > 0 && (
        <div className="sgp-surface">
          <h2 style={{ fontFamily: "var(--font-display)", fontSize: "18px", margin: "0 0 12px" }}>
            Applicant Review Queue ({adminApplications.length})
          </h2>
          <div className="sgp-table-wrap">
            <table className="sgp-table">
              <thead>
                <tr>
                  <th>Applicant</th>
                  <th>Opportunity</th>
                  <th>Status</th>
                  <th>Review Actions</th>
                </tr>
              </thead>
              <tbody>
                {adminApplications.map((app) => (
                  <tr key={app.id}>
                    <td>
                      <div style={{ fontWeight: 600, color: "var(--text-primary)" }}>
                        {app.applicantName ?? "Applicant"}
                      </div>
                      <div style={{ fontSize: "12px" }}>{app.applicantEmail ?? ""}</div>
                    </td>
                    <td>{app.opportunity?.title ?? app.opportunityId}</td>
                    <td>{app.status}</td>
                    <td>
                      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className="sgp-btn sgp-btn-ghost sgp-btn-sm"
                          onClick={() => handleApplicationStatus(app.id, "SHORTLISTED")}
                        >
                          Shortlist
                        </button>
                        <button
                          type="button"
                          className="sgp-btn sgp-btn-primary sgp-btn-sm"
                          onClick={() => handleApplicationStatus(app.id, "ACCEPTED")}
                        >
                          Accept
                        </button>
                        <button
                          type="button"
                          className="sgp-btn sgp-btn-ghost sgp-btn-sm"
                          onClick={() => handleApplicationStatus(app.id, "DECLINED")}
                        >
                          Decline
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
