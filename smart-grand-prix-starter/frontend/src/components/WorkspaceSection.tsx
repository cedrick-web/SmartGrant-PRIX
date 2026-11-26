import { useEffect, useState } from "react";
import { CreditCard, Download, FileText, KeyRound, LogOut, ShieldCheck, Upload, UserCheck } from "lucide-react";
import { apiDownload, apiRequest, apiUpload } from "../lib/api";
import { formatDate, formatRoleLabel, formatRwf } from "../lib/formatters";
import type {
  ApplicationItem,
  AuditLogItem,
  BusinessDocumentItem,
  BusinessItem,
  CredentialItem,
  OrganizationItem,
  OwnedBusinessItem,
  PaymentTransactionItem,
  ProfessionalProfile,
  PublicUser,
  ReleaseGateReport,
  S2SVerificationResult,
  SessionItem,
} from "../types";
import { AdminGovernanceTab } from "./AdminGovernanceTab";

interface WorkspaceSectionProps {
  token: string | null;
  currentUser: PublicUser | null;
  onAuthenticated: (token: string, user: PublicUser) => void;
  onLogout: () => void;
  onDataChanged: () => void;
}

type AuthMode = "login" | "register" | "claim-admin";
type WorkspaceTab = "profile" | "business" | "payments" | "admin";

export function WorkspaceSection({
  token,
  currentUser,
  onAuthenticated,
  onLogout,
  onDataChanged,
}: WorkspaceSectionProps) {
  const [authMode, setAuthMode] = useState<AuthMode>("login");
  const [bootstrapStatus, setBootstrapStatus] = useState<{
    adminClaimed: boolean;
    envPasscodeConfigured: boolean;
  } | null>(null);

  // Auth form fields
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [accountType, setAccountType] = useState<"MEMBER" | "BUSINESS_OWNER">("MEMBER");
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Authenticated workspace state
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("profile");
  const [profile, setProfile] = useState<ProfessionalProfile | null>(null);
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [applications, setApplications] = useState<ApplicationItem[]>([]);
  const [ownedBusinesses, setOwnedBusinesses] = useState<OwnedBusinessItem[]>([]);
  const [payments, setPayments] = useState<PaymentTransactionItem[]>([]);
  const [organizations, setOrganizations] = useState<OrganizationItem[]>([]);

  // Admin & Issuer state
  const [adminBusinesses, setAdminBusinesses] = useState<BusinessItem[]>([]);
  const [adminBusinessDocs, setAdminBusinessDocs] = useState<BusinessDocumentItem[]>([]);
  const [adminUsers, setAdminUsers] = useState<PublicUser[]>([]);
  const [adminApplications, setAdminApplications] = useState<ApplicationItem[]>([]);
  const [issuerCredentials, setIssuerCredentials] = useState<CredentialItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [releaseGate, setReleaseGate] = useState<ReleaseGateReport | null>(null);

  // Profile form state
  const [headline, setHeadline] = useState("");
  const [biography, setBiography] = useState("");
  const [skills, setSkills] = useState("");
  const [district, setDistrict] = useState("Gasabo");
  const [workspaceNotice, setWorkspaceNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Add Service form state
  const [serviceBizId, setServiceBizId] = useState("");
  const [serviceName, setServiceName] = useState("");
  const [serviceDesc, setServiceDesc] = useState("");

  // Verification Document upload state
  const [docBizId, setDocBizId] = useState("");
  const [docType, setDocType] = useState("RDB Registration Certificate");
  const [docFile, setDocFile] = useState<File | null>(null);

  // Payment sandbox & S2S state
  const [payProvider, setPayProvider] = useState<"rwanda-sandbox-momo" | "rwanda-sandbox-card">(
    "rwanda-sandbox-momo",
  );
  const [payPurpose, setPayPurpose] = useState("Verified Business Listing Annual Review Fee");
  const [payAmount, setPayAmount] = useState("50000");

  useEffect(() => {
    apiRequest<{ adminClaimed: boolean; envPasscodeConfigured: boolean }>("/api/auth/bootstrap-status")
      .then((res) => {
        setBootstrapStatus(res);
        if (!res.adminClaimed && !token) {
          setAuthMode("claim-admin");
        }
      })
      .catch(() => {});
  }, [token]);

  async function loadWorkspaceData() {
    if (!token || !currentUser) return;
    try {
      const [meRes, sessionsRes, appsRes, ownedRes, payRes, orgRes] = await Promise.all([
        apiRequest<{ profile: ProfessionalProfile | null }>("/api/auth/me", { token }),
        apiRequest<{ sessions: SessionItem[] }>("/api/auth/sessions", { token }),
        apiRequest<{ applications: ApplicationItem[] }>("/api/talent/my/applications", { token }),
        apiRequest<{ businesses: OwnedBusinessItem[] }>("/api/businesses/my/owned", { token }),
        apiRequest<{ transactions: PaymentTransactionItem[] }>("/api/payments", { token }),
        apiRequest<{ organizations: OrganizationItem[] }>("/api/intelligence/organizations"),
      ]);

      setProfile(meRes.profile);
      if (meRes.profile) {
        setHeadline(meRes.profile.headline ?? "");
        setBiography(meRes.profile.biography ?? "");
        setSkills(meRes.profile.skills ?? "");
        setDistrict(meRes.profile.district ?? "Gasabo");
      }
      setSessions(sessionsRes.sessions);
      setApplications(appsRes.applications);
      setOwnedBusinesses(ownedRes.businesses);
      if (ownedRes.businesses.length > 0) {
        if (!serviceBizId) setServiceBizId(ownedRes.businesses[0].id);
        if (!docBizId) setDocBizId(ownedRes.businesses[0].id);
      }
      setPayments(payRes.transactions);
      setOrganizations(orgRes.organizations);

      if (currentUser.roles.includes("ADMIN") || currentUser.roles.includes("ISSUER")) {
        const credRes = await apiRequest<{ credentials: CredentialItem[] }>("/api/talent/credentials");
        setIssuerCredentials(credRes.credentials);
      }

      if (currentUser.roles.includes("ADMIN") || currentUser.roles.includes("BUSINESS_OWNER")) {
        const allAppsRes = await apiRequest<{ applications: ApplicationItem[] }>(
          "/api/talent/applications",
          { token },
        );
        setAdminApplications(allAppsRes.applications);
      }

      if (currentUser.roles.includes("ADMIN")) {
        const adminRes = await apiRequest<{
          businesses: BusinessItem[];
          businessDocuments: BusinessDocumentItem[];
          users: PublicUser[];
          auditLogs: AuditLogItem[];
          releaseGate: ReleaseGateReport;
        }>("/api/admin/overview", { token });
        setAdminBusinesses(adminRes.businesses);
        setAdminBusinessDocs(adminRes.businessDocuments ?? []);
        setAdminUsers(adminRes.users);
        setAuditLogs(adminRes.auditLogs);
        setReleaseGate(adminRes.releaseGate ?? null);
      }
    } catch (err) {
      setWorkspaceNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to load workspace data",
      });
    }
  }

  useEffect(() => {
    void loadWorkspaceData();
  }, [token, currentUser?.id]);

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);

    try {
      if (authMode === "login") {
        const res = await apiRequest<{ token: string; user: PublicUser }>("/api/auth/login", {
          method: "POST",
          body: { email: email.trim(), password },
        });
        onAuthenticated(res.token, res.user);
      } else if (authMode === "register") {
        const res = await apiRequest<{ token: string; user: PublicUser }>("/api/auth/register", {
          method: "POST",
          body: {
            email: email.trim(),
            password,
            fullName: fullName.trim(),
            phone: phone.trim(),
            accountType,
          },
        });
        onAuthenticated(res.token, res.user);
      } else {
        const res = await apiRequest<{ token: string; user: PublicUser }>("/api/auth/claim-admin", {
          method: "POST",
          body: {
            email: email.trim(),
            fullName: fullName.trim(),
            password,
          },
        });
        onAuthenticated(res.token, res.user);
      }
      setPassword("");
      onDataChanged();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setWorkspaceNotice(null);
    try {
      const res = await apiRequest<{ profile: ProfessionalProfile }>("/api/talent/profile", {
        method: "PUT",
        token,
        body: { headline, biography, skills, district },
      });
      setProfile(res.profile);
      setWorkspaceNotice({ type: "success", text: "Professional profile saved." });
    } catch (err) {
      setWorkspaceNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to update profile",
      });
    }
  }

  async function handleRevokeSession(jti: string, isCurrent?: boolean) {
    if (!token) return;
    try {
      await apiRequest(`/api/auth/sessions/${jti}`, { method: "DELETE", token });
      if (isCurrent) {
        onLogout();
      } else {
        setWorkspaceNotice({ type: "success", text: "Session revoked persistently." });
        await loadWorkspaceData();
      }
    } catch (err) {
      setWorkspaceNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to revoke session",
      });
    }
  }

  async function handleAddService(e: React.FormEvent) {
    e.preventDefault();
    if (!token || !serviceBizId) return;
    setWorkspaceNotice(null);
    try {
      await apiRequest(`/api/businesses/${serviceBizId}/services`, {
        method: "POST",
        token,
        body: {
          name: serviceName.trim(),
          description: serviceDesc.trim(),
          isPublished: true,
        },
      });
      setServiceName("");
      setServiceDesc("");
      setWorkspaceNotice({ type: "success", text: "Service added to business listing." });
      await loadWorkspaceData();
      onDataChanged();
    } catch (err) {
      setWorkspaceNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to add service",
      });
    }
  }

  async function handleUploadBusinessDocument(e: React.FormEvent) {
    e.preventDefault();
    if (!token || !docBizId || !docFile) {
      setWorkspaceNotice({
        type: "error",
        text: "Select a business and a PDF, PNG, JPEG, or TXT document to upload.",
      });
      return;
    }
    const form = new FormData();
    form.set("documentType", docType.trim());
    form.set("file", docFile);
    try {
      await apiUpload(`/api/businesses/${docBizId}/documents`, form, token);
      setDocFile(null);
      setWorkspaceNotice({
        type: "success",
        text: "Verification document stored securely in private object storage.",
      });
      await loadWorkspaceData();
    } catch (err) {
      setWorkspaceNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Document upload failed",
      });
    }
  }

  async function handleUpdateEnquiryStatus(enquiryId: string, status: "REVIEWED" | "RESPONDED") {
    if (!token) return;
    try {
      await apiRequest(`/api/businesses/enquiries/${enquiryId}/status`, {
        method: "PATCH",
        token,
        body: { status },
      });
      await loadWorkspaceData();
    } catch (err) {
      setWorkspaceNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to update enquiry",
      });
    }
  }

  async function handleCreatePayment(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setWorkspaceNotice(null);
    try {
      const res = await apiRequest<{ transaction: PaymentTransactionItem }>("/api/payments", {
        method: "POST",
        token,
        body: {
          provider: payProvider,
          purpose: payPurpose.trim(),
          amountMinor: Number(payAmount),
          idempotencyKey: `ui-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        },
      });
      setWorkspaceNotice({
        type: "success",
        text: `Sandbox payment ${res.transaction.providerReference} created in PENDING state.`,
      });
      await loadWorkspaceData();
    } catch (err) {
      setWorkspaceNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to create sandbox payment",
      });
    }
  }

  async function handleSimulateWebhook(txId: string, outcome: "SUCCEEDED" | "FAILED") {
    if (!token) return;
    setWorkspaceNotice(null);
    try {
      await apiRequest(`/api/payments/${txId}/simulate-webhook`, {
        method: "POST",
        token,
        body: { status: outcome },
      });
      setWorkspaceNotice({
        type: "success",
        text: `Signed webhook verified and transaction transitioned to ${outcome}.`,
      });
      await loadWorkspaceData();
    } catch (err) {
      setWorkspaceNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Webhook simulation failed",
      });
    }
  }

  async function handleVerifyS2S(txId: string) {
    if (!token) return;
    setWorkspaceNotice(null);
    try {
      const res = await apiRequest<{ verification: S2SVerificationResult }>(
        `/api/payments/${txId}/verify-s2s`,
        { method: "POST", token },
      );
      setWorkspaceNotice({
        type: "success",
        text: `S2S Verified (${res.verification.mode}) · Net ${formatRwf(res.verification.netSettlementMinor)} · Ref ${res.verification.settlementReference}`,
      });
      await loadWorkspaceData();
    } catch (err) {
      setWorkspaceNotice({
        type: "error",
        text: err instanceof Error ? err.message : "S2S verification failed",
      });
    }
  }

  if (!token || !currentUser) {
    const canClaimAdmin =
      !bootstrapStatus?.adminClaimed || Boolean(bootstrapStatus?.envPasscodeConfigured);

    return (
      <section className="sgp-section" aria-labelledby="auth-heading">
        <div style={{ maxWidth: "560px", margin: "0 auto" }}>
          <p className="sgp-kicker">Workspace &amp; Platform Console</p>
          <h1 id="auth-heading" className="sgp-section-title">
            Sign in, register, or initialize administration.
          </h1>
          <p className="sgp-lead" style={{ marginBottom: "22px", fontSize: "15px" }}>
            Access business listings, private verification files, enquiry inboxes, job
            applications, RWF payment S2S verification, and directory moderation.
          </p>

          <div className="sgp-segmented" style={{ marginBottom: "20px" }}>
            <button
              type="button"
              className={`sgp-seg-btn ${authMode === "login" ? "is-active" : ""}`}
              onClick={() => {
                setAuthMode("login");
                setAuthError(null);
              }}
            >
              Sign In
            </button>
            <button
              type="button"
              className={`sgp-seg-btn ${authMode === "register" ? "is-active" : ""}`}
              onClick={() => {
                setAuthMode("register");
                setAuthError(null);
              }}
            >
              Create Account
            </button>
            {canClaimAdmin && (
              <button
                type="button"
                className={`sgp-seg-btn ${authMode === "claim-admin" ? "is-active" : ""}`}
                onClick={() => {
                  setAuthMode("claim-admin");
                  setAuthError(null);
                }}
              >
                {bootstrapStatus?.adminClaimed ? "Admin Passcode Sign In" : "Claim Admin Console"}
              </button>
            )}
          </div>

          <form className="sgp-surface" onSubmit={handleAuthSubmit}>
            {authMode === "claim-admin" && !bootstrapStatus?.adminClaimed && (
              <div className="sgp-alert" style={{ marginBottom: "16px" }}>
                First-run setup: claim the administrator account by choosing an email and password
                (minimum 8 characters). This setup locks automatically once claimed.
              </div>
            )}

            <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              {(authMode === "register" || authMode === "claim-admin") && (
                <div className="sgp-field">
                  <label className="sgp-label" htmlFor="auth-fullname">
                    Full Name
                  </label>
                  <input
                    id="auth-fullname"
                    className="sgp-input"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Cedrick Habimana"
                    required
                  />
                </div>
              )}

              <div className="sgp-field">
                <label className="sgp-label" htmlFor="auth-email">
                  Email Address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  className="sgp-input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@smartgrandprix.rw"
                  required
                />
              </div>

              <div className="sgp-field">
                <label className="sgp-label" htmlFor="auth-password">
                  {authMode === "claim-admin" && bootstrapStatus?.envPasscodeConfigured
                    ? "Configured Admin Passcode"
                    : "Password (min 8 characters)"}
                </label>
                <input
                  id="auth-password"
                  type="password"
                  className="sgp-input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                />
              </div>

              {authMode === "register" && (
                <>
                  <div className="sgp-field">
                    <label className="sgp-label" htmlFor="auth-phone">
                      Phone Number (Optional)
                    </label>
                    <input
                      id="auth-phone"
                      className="sgp-input"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+250 788 000 000"
                    />
                  </div>

                  <div className="sgp-field">
                    <label className="sgp-label" htmlFor="auth-account-type">
                      Account Purpose
                    </label>
                    <select
                      id="auth-account-type"
                      className="sgp-select"
                      value={accountType}
                      onChange={(e) =>
                        setAccountType(e.target.value as "MEMBER" | "BUSINESS_OWNER")
                      }
                    >
                      <option value="MEMBER">Motorsport Professional / Applicant</option>
                      <option value="BUSINESS_OWNER">Business Owner / Workshop Representative</option>
                    </select>
                  </div>
                </>
              )}

              {authError && <div className="sgp-alert sgp-alert-error">{authError}</div>}

              <button type="submit" className="sgp-btn sgp-btn-primary" disabled={authBusy}>
                <UserCheck size={16} aria-hidden="true" />
                {authBusy
                  ? "Processing..."
                  : authMode === "login"
                    ? "Sign In"
                    : authMode === "register"
                      ? "Create Account"
                      : "Claim & Enter Admin Console"}
              </button>
            </div>
          </form>
        </div>
      </section>
    );
  }

  const isAdmin = currentUser.roles.includes("ADMIN");
  const isIssuer = currentUser.roles.includes("ISSUER") || isAdmin;

  return (
    <section className="sgp-section" aria-labelledby="workspace-heading">
      <div className="sgp-toolbar">
        <div>
          <p className="sgp-kicker">Signed-In Workspace</p>
          <h1 id="workspace-heading" className="sgp-section-title">
            {currentUser.fullName}
          </h1>
          <div className="sgp-meta-line">
            <span>{currentUser.email}</span>
            <span aria-hidden="true">·</span>
            <span>{currentUser.roles.map(formatRoleLabel).join(" / ")}</span>
          </div>
        </div>

        <button type="button" className="sgp-btn sgp-btn-secondary sgp-btn-sm" onClick={onLogout}>
          <LogOut size={15} aria-hidden="true" />
          Sign Out
        </button>
      </div>

      <div className="sgp-segmented" style={{ marginBottom: "24px" }}>
        <button
          type="button"
          className={`sgp-seg-btn ${activeTab === "profile" ? "is-active" : ""}`}
          onClick={() => setActiveTab("profile")}
        >
          Profile &amp; Sessions
        </button>
        <button
          type="button"
          className={`sgp-seg-btn ${activeTab === "business" ? "is-active" : ""}`}
          onClick={() => setActiveTab("business")}
        >
          Business &amp; Docs ({ownedBusinesses.length})
        </button>
        <button
          type="button"
          className={`sgp-seg-btn ${activeTab === "payments" ? "is-active" : ""}`}
          onClick={() => setActiveTab("payments")}
        >
          Payments &amp; S2S (RWF)
        </button>
        {isIssuer && (
          <button
            type="button"
            className={`sgp-seg-btn ${activeTab === "admin" ? "is-active" : ""}`}
            onClick={() => setActiveTab("admin")}
          >
            {isAdmin ? "Admin & Release Gate" : "Credential Issuer"}
          </button>
        )}
      </div>

      {workspaceNotice && (
        <div
          className={`sgp-alert ${
            workspaceNotice.type === "success" ? "sgp-alert-success" : "sgp-alert-error"
          }`}
          style={{ marginBottom: "20px" }}
        >
          {workspaceNotice.text}
        </div>
      )}

      {activeTab === "profile" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <div className="sgp-grid-2">
            <form className="sgp-surface" onSubmit={handleSaveProfile}>
              <h2 style={{ fontFamily: "var(--font-display)", fontSize: "19px", margin: "0 0 14px" }}>
                Professional Profile
              </h2>
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <div className="sgp-field">
                  <label className="sgp-label" htmlFor="prof-headline">
                    Headline
                  </label>
                  <input
                    id="prof-headline"
                    className="sgp-input"
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                    placeholder="e.g. Motorsport Suspension Technician"
                  />
                </div>
                <div className="sgp-field">
                  <label className="sgp-label" htmlFor="prof-district">
                    District
                  </label>
                  <input
                    id="prof-district"
                    className="sgp-input"
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    placeholder="Gasabo"
                  />
                </div>
                <div className="sgp-field">
                  <label className="sgp-label" htmlFor="prof-skills">
                    Technical Skills
                  </label>
                  <input
                    id="prof-skills"
                    className="sgp-input"
                    value={skills}
                    onChange={(e) => setSkills(e.target.value)}
                    placeholder="TIG welding, CAN-bus telemetry, gravel setups"
                  />
                </div>
                <div className="sgp-field">
                  <label className="sgp-label" htmlFor="prof-bio">
                    Biography
                  </label>
                  <textarea
                    id="prof-bio"
                    className="sgp-textarea"
                    value={biography}
                    onChange={(e) => setBiography(e.target.value)}
                    placeholder="Outline certifications, workshop background, and motorsport roles..."
                  />
                </div>
                <button type="submit" className="sgp-btn sgp-btn-primary">
                  Save Profile
                </button>
                {profile && (
                  <p className="sgp-meta-line" style={{ margin: 0 }}>
                    Last updated {formatDate(profile.updatedAt)}
                  </p>
                )}
              </div>
            </form>

            <div className="sgp-surface">
              <h2 style={{ fontFamily: "var(--font-display)", fontSize: "19px", margin: "0 0 14px" }}>
                My Opportunity Applications ({applications.length})
              </h2>
              {applications.length === 0 ? (
                <p style={{ color: "var(--text-muted)", fontSize: "14px", margin: 0 }}>
                  No applications submitted yet. Visit the Opportunities tab to apply for jobs,
                  internships, or training cohorts.
                </p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                  {applications.map((app) => (
                    <div
                      key={app.id}
                      style={{
                        paddingTop: "12px",
                        borderTop: "1px solid var(--border-hairline)",
                      }}
                    >
                      <div style={{ fontWeight: 600 }}>
                        {app.opportunity?.title ?? app.opportunityId}
                      </div>
                      <div className="sgp-meta-line" style={{ margin: "4px 0" }}>
                        <span>{app.opportunity?.organizationName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="sgp-status-text sgp-status-verified">{app.status}</span>
                        <span aria-hidden="true">·</span>
                        <span className="sgp-tabular">{formatDate(app.createdAt)}</span>
                      </div>
                      {app.coverMessage && (
                        <p style={{ color: "var(--text-secondary)", fontSize: "13px", margin: 0 }}>
                          {app.coverMessage}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="sgp-surface">
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "12px" }}>
              <KeyRound size={17} aria-hidden="true" style={{ color: "var(--accent-gold)" }} />
              <h2 style={{ fontFamily: "var(--font-display)", fontSize: "18px", margin: 0 }}>
                Persistent Active &amp; Revoked Sessions ({sessions.length})
              </h2>
            </div>
            <div className="sgp-table-wrap">
              <table className="sgp-table">
                <thead>
                  <tr>
                    <th>Session ID</th>
                    <th>Mode</th>
                    <th>Created</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {sessions.map((s) => (
                    <tr key={s.jti}>
                      <td className="sgp-mono" style={{ fontSize: "12px" }}>
                        {s.jti.slice(0, 12)} {s.isCurrent ? "(Current)" : ""}
                      </td>
                      <td>{s.authMode.toUpperCase()}</td>
                      <td className="sgp-tabular">{formatDate(s.createdAt)}</td>
                      <td>
                        <span
                          className={`sgp-status-text ${
                            s.revokedAt ? "sgp-status-danger" : "sgp-status-verified"
                          }`}
                        >
                          {s.revokedAt ? "REVOKED" : "ACTIVE"}
                        </span>
                      </td>
                      <td>
                        {!s.revokedAt && (
                          <button
                            type="button"
                            className="sgp-btn sgp-btn-ghost sgp-btn-sm"
                            onClick={() => void handleRevokeSession(s.jti, s.isCurrent)}
                          >
                            Revoke Session
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === "business" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          {ownedBusinesses.length === 0 ? (
            <div className="sgp-surface">
              <p style={{ color: "var(--text-secondary)", margin: 0 }}>
                You do not own a registered business yet. Open the Business Directory tab and click
                “Register a Business” to submit one for verification.
              </p>
            </div>
          ) : (
            <>
              <div className="sgp-grid-2">
                <form className="sgp-surface" onSubmit={handleAddService}>
                  <h2 style={{ fontFamily: "var(--font-display)", fontSize: "18px", margin: "0 0 14px" }}>
                    Add Service to Business Listing
                  </h2>
                  <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                    <div className="sgp-field">
                      <label className="sgp-label" htmlFor="srv-biz">
                        Business
                      </label>
                      <select
                        id="srv-biz"
                        className="sgp-select"
                        value={serviceBizId}
                        onChange={(e) => setServiceBizId(e.target.value)}
                      >
                        {ownedBusinesses.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name} ({b.status})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sgp-field">
                      <label className="sgp-label" htmlFor="srv-name">
                        Service Title
                      </label>
                      <input
                        id="srv-name"
                        className="sgp-input"
                        value={serviceName}
                        onChange={(e) => setServiceName(e.target.value)}
                        placeholder="e.g. Pre-Event Safety & Harness Audit"
                        required
                      />
                    </div>
                    <div className="sgp-field">
                      <label className="sgp-label" htmlFor="srv-desc">
                        Service Specification
                      </label>
                      <textarea
                        id="srv-desc"
                        className="sgp-textarea"
                        value={serviceDesc}
                        onChange={(e) => setServiceDesc(e.target.value)}
                        placeholder="Describe scope, turnaround time, and equipment..."
                        required
                      />
                    </div>
                    <button type="submit" className="sgp-btn sgp-btn-primary sgp-btn-sm">
                      Publish Service
                    </button>
                  </div>
                </form>

                <form className="sgp-surface" onSubmit={handleUploadBusinessDocument}>
                  <h2 style={{ fontFamily: "var(--font-display)", fontSize: "18px", margin: "0 0 14px" }}>
                    Upload Private Verification Document
                  </h2>
                  <p style={{ color: "var(--text-muted)", fontSize: "13px", margin: "0 0 12px" }}>
                    Files are stored outside the public web root and accessible only to you and
                    verifying administrators.
                  </p>
                  <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                    <div className="sgp-field">
                      <label className="sgp-label" htmlFor="doc-biz">
                        Business
                      </label>
                      <select
                        id="doc-biz"
                        className="sgp-select"
                        value={docBizId}
                        onChange={(e) => setDocBizId(e.target.value)}
                      >
                        {ownedBusinesses.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sgp-field">
                      <label className="sgp-label" htmlFor="doc-type">
                        Document Classification
                      </label>
                      <select
                        id="doc-type"
                        className="sgp-select"
                        value={docType}
                        onChange={(e) => setDocType(e.target.value)}
                      >
                        <option value="RDB Registration Certificate">RDB Registration Certificate</option>
                        <option value="FIA / RAC Homologation Record">FIA / RAC Homologation Record</option>
                        <option value="Workshop Liability Insurance">Workshop Liability Insurance</option>
                        <option value="Tax Clearance Certificate">Tax Clearance Certificate</option>
                      </select>
                    </div>
                    <div className="sgp-field">
                      <label className="sgp-label" htmlFor="doc-file">
                        File (PDF, PNG, JPEG, or TXT · Max 5 MB)
                      </label>
                      <input
                        id="doc-file"
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg,.txt"
                        className="sgp-input"
                        onChange={(e) => setDocFile(e.target.files?.[0] ?? null)}
                        required
                      />
                    </div>
                    <button type="submit" className="sgp-btn sgp-btn-primary sgp-btn-sm">
                      <Upload size={14} aria-hidden="true" />
                      Upload to Private Storage
                    </button>
                  </div>
                </form>
              </div>

              {ownedBusinesses.map((biz) => (
                <div key={biz.id} className="sgp-surface">
                  <div className="sgp-meta-line" style={{ marginBottom: "6px" }}>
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
                    <span aria-hidden="true">·</span>
                    <span>{biz.district}</span>
                  </div>
                  <h3 style={{ fontFamily: "var(--font-display)", fontSize: "19px", margin: "0 0 12px" }}>
                    {biz.name}
                  </h3>

                  {biz.documents && biz.documents.length > 0 && (
                    <div style={{ marginBottom: "16px", paddingBottom: "14px", borderBottom: "1px solid var(--border-hairline)" }}>
                      <strong style={{ fontSize: "13px", display: "block", marginBottom: "8px" }}>
                        Uploaded Verification Files ({biz.documents.length})
                      </strong>
                      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                        {biz.documents.map((doc) => (
                          <button
                            key={doc.id}
                            type="button"
                            className="sgp-btn sgp-btn-secondary sgp-btn-sm"
                            onClick={() =>
                              void apiDownload(
                                `/api/files/business-documents/${doc.id}`,
                                doc.originalName,
                                token,
                              )
                            }
                          >
                            <FileText size={13} aria-hidden="true" />
                            {doc.documentType} ({doc.originalName})
                            <Download size={13} aria-hidden="true" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <strong style={{ fontSize: "14px", display: "block", marginBottom: "10px" }}>
                    Customer Enquiry Inbox ({biz.enquiries.length})
                  </strong>
                  {biz.enquiries.length === 0 ? (
                    <p style={{ color: "var(--text-muted)", fontSize: "14px", margin: 0 }}>
                      No customer enquiries received yet.
                    </p>
                  ) : (
                    <div className="sgp-table-wrap">
                      <table className="sgp-table">
                        <thead>
                          <tr>
                            <th>Sender</th>
                            <th>Message</th>
                            <th>Status</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {biz.enquiries.map((enq) => (
                            <tr key={enq.id}>
                              <td>
                                <div style={{ fontWeight: 600, color: "var(--text-primary)" }}>
                                  {enq.senderName}
                                </div>
                                <div style={{ fontSize: "12px" }}>{enq.senderEmail}</div>
                              </td>
                              <td>{enq.message}</td>
                              <td>{enq.status}</td>
                              <td>
                                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                                  <button
                                    type="button"
                                    className="sgp-btn sgp-btn-ghost sgp-btn-sm"
                                    onClick={() => handleUpdateEnquiryStatus(enq.id, "REVIEWED")}
                                  >
                                    Mark Reviewed
                                  </button>
                                  <button
                                    type="button"
                                    className="sgp-btn sgp-btn-secondary sgp-btn-sm"
                                    onClick={() => handleUpdateEnquiryStatus(enq.id, "RESPONDED")}
                                  >
                                    Mark Responded
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ))}
            </>
          )}
        </div>
      )}

      {activeTab === "payments" && (
        <div className="sgp-split-layout">
          <div className="sgp-surface">
            <h2 style={{ fontFamily: "var(--font-display)", fontSize: "19px", margin: "0 0 14px" }}>
              RWF Transactions, Webhook &amp; S2S Verification
            </h2>
            <div className="sgp-table-wrap">
              <table className="sgp-table">
                <thead>
                  <tr>
                    <th>Reference</th>
                    <th>Purpose &amp; Settlement</th>
                    <th className="num">Amount</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((tx) => (
                    <tr key={tx.id}>
                      <td className="sgp-mono" style={{ fontSize: "12px" }}>
                        {tx.providerReference ?? tx.id}
                      </td>
                      <td>
                        <div style={{ color: "var(--text-primary)", fontWeight: 500 }}>
                          {tx.purpose}
                        </div>
                        <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                          {tx.provider}
                          {tx.settlementReference ? ` · Settlement ${tx.settlementReference}` : ""}
                        </div>
                      </td>
                      <td className="num">
                        <div>{formatRwf(tx.amountMinor)}</div>
                        {typeof tx.feeMinor === "number" && (
                          <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                            Fee {formatRwf(tx.feeMinor)}
                          </div>
                        )}
                      </td>
                      <td>
                        <span
                          className={`sgp-status-text ${
                            tx.status === "SUCCEEDED"
                              ? "sgp-status-verified"
                              : tx.status === "PENDING"
                                ? "sgp-status-pending"
                                : "sgp-status-danger"
                          }`}
                        >
                          {tx.status}
                        </span>
                        {tx.s2sVerifiedAt && (
                          <div style={{ fontSize: "11px", color: "var(--status-verified)", marginTop: "3px" }}>
                            S2S Verified
                          </div>
                        )}
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                          {tx.status === "PENDING" && (
                            <>
                              <button
                                type="button"
                                className="sgp-btn sgp-btn-primary sgp-btn-sm"
                                onClick={() => handleSimulateWebhook(tx.id, "SUCCEEDED")}
                              >
                                Settle
                              </button>
                              <button
                                type="button"
                                className="sgp-btn sgp-btn-ghost sgp-btn-sm"
                                onClick={() => handleSimulateWebhook(tx.id, "FAILED")}
                              >
                                Fail
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            className="sgp-btn sgp-btn-secondary sgp-btn-sm"
                            onClick={() => void handleVerifyS2S(tx.id)}
                          >
                            <ShieldCheck size={13} aria-hidden="true" />
                            Verify S2S
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <form className="sgp-surface" onSubmit={handleCreatePayment}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "12px" }}>
              <CreditCard size={18} aria-hidden="true" style={{ color: "var(--accent-gold)" }} />
              <h2 style={{ fontFamily: "var(--font-display)", fontSize: "18px", margin: 0 }}>
                Create Sandbox Intent
              </h2>
            </div>
            <p style={{ color: "var(--text-muted)", fontSize: "13px", margin: "0 0 14px" }}>
              Uses idempotency keys, HMAC-SHA256 webhook verification, and S2S reconciliation
              checks. Configure upstream provider URL &amp; key in environment secrets for live
              merchant calls.
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <div className="sgp-field">
                <label className="sgp-label" htmlFor="pay-provider">
                  Provider Adapter
                </label>
                <select
                  id="pay-provider"
                  className="sgp-select"
                  value={payProvider}
                  onChange={(e) =>
                    setPayProvider(
                      e.target.value as "rwanda-sandbox-momo" | "rwanda-sandbox-card",
                    )
                  }
                >
                  <option value="rwanda-sandbox-momo">Rwanda Mobile Money Adapter</option>
                  <option value="rwanda-sandbox-card">Rwanda Card Gateway Adapter</option>
                </select>
              </div>
              <div className="sgp-field">
                <label className="sgp-label" htmlFor="pay-purpose">
                  Payment Purpose
                </label>
                <input
                  id="pay-purpose"
                  className="sgp-input"
                  value={payPurpose}
                  onChange={(e) => setPayPurpose(e.target.value)}
                  required
                />
              </div>
              <div className="sgp-field">
                <label className="sgp-label" htmlFor="pay-amount">
                  Amount (RWF)
                </label>
                <input
                  id="pay-amount"
                  type="number"
                  min={1000}
                  step={500}
                  className="sgp-input sgp-mono"
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  required
                />
              </div>
              <button type="submit" className="sgp-btn sgp-btn-primary">
                Create Payment Intent
              </button>
            </div>
          </form>
        </div>
      )}

      {activeTab === "admin" && isIssuer && (
        <AdminGovernanceTab
          token={token}
          isAdmin={isAdmin}
          organizations={organizations}
          adminBusinesses={adminBusinesses}
          businessDocuments={adminBusinessDocs}
          adminUsers={adminUsers}
          adminApplications={adminApplications}
          issuerCredentials={issuerCredentials}
          auditLogs={auditLogs}
          releaseGate={releaseGate}
          onRefresh={loadWorkspaceData}
          onDataChanged={onDataChanged}
          onNotice={setWorkspaceNotice}
        />
      )}
    </section>
  );
}
