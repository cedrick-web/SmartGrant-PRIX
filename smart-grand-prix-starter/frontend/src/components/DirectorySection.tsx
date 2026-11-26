import { useEffect, useState } from "react";
import { Building2, Mail, MapPin, Phone, Plus, Search, Send } from "lucide-react";
import { apiRequest } from "../lib/api";
import { isValidEmail } from "../lib/formatters";
import type { BusinessItem, PublicUser } from "../types";

interface DirectorySectionProps {
  token: string | null;
  currentUser: PublicUser | null;
  initialSlug?: string | null;
  onClearInitialSlug: () => void;
  onRequireAuth: () => void;
  onDataChanged: () => void;
}

export function DirectorySection({
  token,
  currentUser,
  initialSlug,
  onClearInitialSlug,
  onRequireAuth,
  onDataChanged,
}: DirectorySectionProps) {
  const [businesses, setBusinesses] = useState<BusinessItem[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [districts, setDistricts] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [districtFilter, setDistrictFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [selectedBusiness, setSelectedBusiness] = useState<BusinessItem | null>(null);

  // Enquiry form state
  const [senderName, setSenderName] = useState(currentUser?.fullName ?? "");
  const [senderEmail, setSenderEmail] = useState(currentUser?.email ?? "");
  const [selectedServiceId, setSelectedServiceId] = useState("");
  const [enquiryMessage, setEnquiryMessage] = useState("");
  const [enquiryBusy, setEnquiryBusy] = useState(false);
  const [enquiryFeedback, setEnquiryFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Register new business form state
  const [showRegisterForm, setShowRegisterForm] = useState(false);
  const [bizName, setBizName] = useState("");
  const [bizDistrict, setBizDistrict] = useState("Gasabo");
  const [bizCategory, setBizCategory] = useState("Rally Preparation");
  const [bizEmail, setBizEmail] = useState("");
  const [bizPhone, setBizPhone] = useState("");
  const [bizWebsite, setBizWebsite] = useState("");
  const [bizDescription, setBizDescription] = useState("");
  const [registerBusy, setRegisterBusy] = useState(false);
  const [registerFeedback, setRegisterFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (currentUser) {
      if (!senderName) setSenderName(currentUser.fullName);
      if (!senderEmail) setSenderEmail(currentUser.email);
    }
  }, [currentUser]);

  async function loadBusinesses() {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      if (districtFilter !== "all") params.set("district", districtFilter);
      if (categoryFilter !== "all") params.set("category", categoryFilter);

      const data = await apiRequest<{
        businesses: BusinessItem[];
        categories: string[];
        districts: string[];
      }>(`/api/businesses?${params.toString()}`, { token });

      setBusinesses(data.businesses);
      setCategories(data.categories);
      setDistricts(data.districts);

      if (initialSlug) {
        const match = data.businesses.find((b) => b.slug === initialSlug || b.id === initialSlug);
        if (match) setSelectedBusiness(match);
        onClearInitialSlug();
      } else if (selectedBusiness) {
        const refreshed = data.businesses.find((b) => b.id === selectedBusiness.id);
        setSelectedBusiness(refreshed ?? data.businesses[0] ?? null);
      } else if (data.businesses.length > 0) {
        setSelectedBusiness(data.businesses[0]);
      } else {
        setSelectedBusiness(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load directory");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadBusinesses();
  }, [query, districtFilter, categoryFilter, token]);

  async function handleSubmitEnquiry(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedBusiness) return;
    setEnquiryFeedback(null);

    if (senderName.trim().length < 2) {
      setEnquiryFeedback({ type: "error", text: "Please enter your name." });
      return;
    }
    if (!isValidEmail(senderEmail)) {
      setEnquiryFeedback({ type: "error", text: "Please enter a valid email address." });
      return;
    }
    if (enquiryMessage.trim().length < 10) {
      setEnquiryFeedback({
        type: "error",
        text: "Enquiry message must be at least 10 characters.",
      });
      return;
    }

    setEnquiryBusy(true);
    try {
      const res = await apiRequest<{ enquiryCount: number }>(
        `/api/businesses/${selectedBusiness.id}/enquiries`,
        {
          method: "POST",
          token,
          body: {
            serviceId: selectedServiceId || undefined,
            senderName: senderName.trim(),
            senderEmail: senderEmail.trim(),
            message: enquiryMessage.trim(),
          },
        },
      );
      setEnquiryMessage("");
      setSelectedServiceId("");
      setEnquiryFeedback({
        type: "success",
        text: `Enquiry delivered to ${selectedBusiness.name}.`,
      });
      setBusinesses((prev) =>
        prev.map((b) =>
          b.id === selectedBusiness.id ? { ...b, enquiryCount: res.enquiryCount } : b,
        ),
      );
      setSelectedBusiness((prev) =>
        prev ? { ...prev, enquiryCount: res.enquiryCount } : null,
      );
      onDataChanged();
    } catch (err) {
      setEnquiryFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to send enquiry",
      });
    } finally {
      setEnquiryBusy(false);
    }
  }

  async function handleRegisterBusiness(e: React.FormEvent) {
    e.preventDefault();
    setRegisterFeedback(null);

    if (!token) {
      onRequireAuth();
      return;
    }
    if (bizName.trim().length < 3) {
      setRegisterFeedback({ type: "error", text: "Business name must be at least 3 characters." });
      return;
    }
    if (bizDescription.trim().length < 20) {
      setRegisterFeedback({
        type: "error",
        text: "Please provide at least 20 characters describing your capabilities.",
      });
      return;
    }

    setRegisterBusy(true);
    try {
      const res = await apiRequest<{ business: BusinessItem }>("/api/businesses", {
        method: "POST",
        token,
        body: {
          name: bizName.trim(),
          district: bizDistrict,
          categories: [bizCategory],
          email: bizEmail.trim() || undefined,
          phone: bizPhone.trim() || undefined,
          website: bizWebsite.trim() || undefined,
          description: bizDescription.trim(),
        },
      });
      setBizName("");
      setBizDescription("");
      setBizEmail("");
      setBizPhone("");
      setBizWebsite("");
      setRegisterFeedback({
        type: "success",
        text: `${res.business.name} submitted for admin review (status: PENDING_REVIEW). Manage its services in Workspace.`,
      });
      onDataChanged();
    } catch (err) {
      setRegisterFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Business registration failed",
      });
    } finally {
      setRegisterBusy(false);
    }
  }

  return (
    <section className="sgp-section" aria-labelledby="directory-heading">
      <div className="sgp-toolbar">
        <div>
          <p className="sgp-kicker">Business Directory · Rwanda</p>
          <h1 id="directory-heading" className="sgp-section-title">
            Verified motorsport &amp; automotive providers.
          </h1>
        </div>
        <button
          type="button"
          className="sgp-btn sgp-btn-primary"
          onClick={() => {
            if (!token) {
              onRequireAuth();
            } else {
              setShowRegisterForm((v) => !v);
            }
          }}
        >
          <Plus size={16} aria-hidden="true" />
          {showRegisterForm ? "Close Registration Form" : "Register a Business"}
        </button>
      </div>

      {showRegisterForm && (
        <form
          className="sgp-surface"
          style={{ marginBottom: "24px" }}
          onSubmit={handleRegisterBusiness}
        >
          <h2 style={{ fontFamily: "var(--font-display)", fontSize: "18px", margin: "0 0 14px" }}>
            Submit Business for Directory Verification
          </h2>
          <div className="sgp-grid-2">
            <div className="sgp-field">
              <label className="sgp-label" htmlFor="reg-biz-name">
                Business Name
              </label>
              <input
                id="reg-biz-name"
                className="sgp-input"
                value={bizName}
                onChange={(e) => setBizName(e.target.value)}
                placeholder="e.g. Kigali Chassis & Welding Works"
                required
              />
            </div>
            <div className="sgp-field">
              <label className="sgp-label" htmlFor="reg-biz-district">
                Rwanda District
              </label>
              <select
                id="reg-biz-district"
                className="sgp-select"
                value={bizDistrict}
                onChange={(e) => setBizDistrict(e.target.value)}
              >
                {districts.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div className="sgp-field">
              <label className="sgp-label" htmlFor="reg-biz-category">
                Primary Category
              </label>
              <select
                id="reg-biz-category"
                className="sgp-select"
                value={bizCategory}
                onChange={(e) => setBizCategory(e.target.value)}
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="sgp-field">
              <label className="sgp-label" htmlFor="reg-biz-phone">
                Phone Contact
              </label>
              <input
                id="reg-biz-phone"
                className="sgp-input"
                value={bizPhone}
                onChange={(e) => setBizPhone(e.target.value)}
                placeholder="+250 788 000 000"
              />
            </div>
            <div className="sgp-field">
              <label className="sgp-label" htmlFor="reg-biz-email">
                Business Email
              </label>
              <input
                id="reg-biz-email"
                type="email"
                className="sgp-input"
                value={bizEmail}
                onChange={(e) => setBizEmail(e.target.value)}
                placeholder="contact@workshop.rw"
              />
            </div>
            <div className="sgp-field">
              <label className="sgp-label" htmlFor="reg-biz-website">
                Website (https://)
              </label>
              <input
                id="reg-biz-website"
                className="sgp-input"
                value={bizWebsite}
                onChange={(e) => setBizWebsite(e.target.value)}
                placeholder="https://workshop.rw"
              />
            </div>
          </div>
          <div className="sgp-field" style={{ marginTop: "14px" }}>
            <label className="sgp-label" htmlFor="reg-biz-desc">
              Technical Capabilities &amp; Workshop Scope
            </label>
            <textarea
              id="reg-biz-desc"
              className="sgp-textarea"
              value={bizDescription}
              onChange={(e) => setBizDescription(e.target.value)}
              placeholder="Describe workshop equipment, vehicle classes supported, and service turnaround..."
              required
            />
          </div>
          {registerFeedback && (
            <div
              className={`sgp-alert ${
                registerFeedback.type === "success" ? "sgp-alert-success" : "sgp-alert-error"
              }`}
              style={{ marginTop: "14px" }}
            >
              {registerFeedback.text}
            </div>
          )}
          <div style={{ marginTop: "16px", display: "flex", gap: "12px" }}>
            <button type="submit" className="sgp-btn sgp-btn-primary" disabled={registerBusy}>
              {registerBusy ? "Submitting..." : "Submit for Verification"}
            </button>
          </div>
        </form>
      )}

      <div className="sgp-media-frame" style={{ height: "156px", marginBottom: "20px" }}>
        <img
          src="/images/directory_service_workshop.jpg"
          alt="High-precision automotive diagnostics and performance workshop bay"
          referrerPolicy="no-referrer"
        />
        <div className="sgp-media-scrim">
          <p className="sgp-media-caption" style={{ margin: 0 }}>
            Every public listing undergoes administrative review before appearing in the verified
            directory.
          </p>
        </div>
      </div>

      <div className="sgp-toolbar">
        <div className="sgp-filter-row">
          <div className="sgp-field" style={{ minWidth: "240px", flex: "1" }}>
            <label className="sgp-label" htmlFor="dir-search">
              Search workshops, services, or categories
            </label>
            <div style={{ position: "relative" }}>
              <input
                id="dir-search"
                className="sgp-input"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search roll-cage, ECU, tyres, Kigali..."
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

          <div className="sgp-field" style={{ minWidth: "170px" }}>
            <label className="sgp-label" htmlFor="dir-district">
              District
            </label>
            <select
              id="dir-district"
              className="sgp-select"
              value={districtFilter}
              onChange={(e) => setDistrictFilter(e.target.value)}
            >
              <option value="all">All Districts</option>
              {districts.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div className="sgp-field" style={{ minWidth: "210px" }}>
            <label className="sgp-label" htmlFor="dir-category">
              Category
            </label>
            <select
              id="dir-category"
              className="sgp-select"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="all">All Categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {error && <div className="sgp-alert sgp-alert-error">{error}</div>}

      <div className="sgp-split-layout">
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          {loading ? (
            <div className="sgp-surface">Loading verified businesses...</div>
          ) : businesses.length === 0 ? (
            <div className="sgp-surface">
              <p style={{ margin: "0 0 12px", color: "var(--text-secondary)" }}>
                No verified businesses match the selected filters.
              </p>
              <button
                type="button"
                className="sgp-btn sgp-btn-secondary sgp-btn-sm"
                onClick={() => {
                  setQuery("");
                  setDistrictFilter("all");
                  setCategoryFilter("all");
                }}
              >
                Reset Directory Filters
              </button>
            </div>
          ) : (
            businesses.map((biz) => {
              const isSelected = selectedBusiness?.id === biz.id;
              return (
                <article
                  key={biz.id}
                  className="sgp-surface sgp-surface-interactive"
                  style={{
                    borderColor: isSelected ? "var(--accent-gold)" : undefined,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-start",
                      gap: "12px",
                    }}
                  >
                    <div>
                      <div className="sgp-meta-line" style={{ marginBottom: "6px" }}>
                        <span className="sgp-status-text sgp-status-verified">Verified</span>
                        <span aria-hidden="true">·</span>
                        <span>{biz.district ?? "Rwanda"}</span>
                        <span aria-hidden="true">·</span>
                        <span>{biz.categories.join(" / ")}</span>
                      </div>
                      <h2
                        style={{
                          fontFamily: "var(--font-display)",
                          fontSize: "20px",
                          margin: "0 0 8px",
                        }}
                      >
                        {biz.name}
                      </h2>
                    </div>
                    <button
                      type="button"
                      className={`sgp-btn sgp-btn-sm ${
                        isSelected ? "sgp-btn-primary" : "sgp-btn-secondary"
                      }`}
                      onClick={() => {
                        setSelectedBusiness(biz);
                        setEnquiryFeedback(null);
                      }}
                    >
                      {isSelected ? "Selected" : "View & Enquire"}
                    </button>
                  </div>
                  <p style={{ color: "var(--text-secondary)", fontSize: "14px", margin: "0 0 12px" }}>
                    {biz.description}
                  </p>
                  <div className="sgp-meta-line">
                    <span className="sgp-tabular">{biz.services.length} published services</span>
                    <span aria-hidden="true">·</span>
                    <span className="sgp-tabular">{biz.enquiryCount} customer enquiries</span>
                  </div>
                </article>
              );
            })
          )}
        </div>

        <aside className="sgp-surface" aria-label="Selected business details and enquiry">
          {selectedBusiness ? (
            <div>
              <div className="sgp-meta-line" style={{ marginBottom: "8px" }}>
                <Building2 size={14} aria-hidden="true" style={{ color: "var(--accent-gold)" }} />
                <span>{selectedBusiness.district ?? "Rwanda"}</span>
                <span aria-hidden="true">·</span>
                <span className="sgp-status-text sgp-status-verified">
                  {selectedBusiness.status}
                </span>
              </div>
              <h2 style={{ fontFamily: "var(--font-display)", fontSize: "22px", margin: "0 0 10px" }}>
                {selectedBusiness.name}
              </h2>
              <p style={{ color: "var(--text-secondary)", fontSize: "14px", margin: "0 0 16px" }}>
                {selectedBusiness.description}
              </p>

              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "6px",
                  paddingBottom: "16px",
                  borderBottom: "1px solid var(--border-hairline)",
                  fontSize: "13px",
                  color: "var(--text-secondary)",
                }}
              >
                {selectedBusiness.district && (
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <MapPin size={14} aria-hidden="true" />
                    <span>{selectedBusiness.district} District, Rwanda</span>
                  </div>
                )}
                {selectedBusiness.phone && (
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <Phone size={14} aria-hidden="true" />
                    <span className="sgp-tabular">{selectedBusiness.phone}</span>
                  </div>
                )}
                {selectedBusiness.email && (
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <Mail size={14} aria-hidden="true" />
                    <span>{selectedBusiness.email}</span>
                  </div>
                )}
              </div>

              <div style={{ padding: "16px 0", borderBottom: "1px solid var(--border-hairline)" }}>
                <h3 style={{ fontSize: "14px", fontWeight: 600, margin: "0 0 10px" }}>
                  Published Services ({selectedBusiness.services.length})
                </h3>
                {selectedBusiness.services.length === 0 ? (
                  <p style={{ fontSize: "13px", color: "var(--text-muted)", margin: 0 }}>
                    No published services listed yet.
                  </p>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                    {selectedBusiness.services.map((srv) => (
                      <div key={srv.id}>
                        <div style={{ fontWeight: 600, fontSize: "14px" }}>{srv.name}</div>
                        <div style={{ color: "var(--text-muted)", fontSize: "13px" }}>
                          {srv.description}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <form onSubmit={handleSubmitEnquiry} style={{ marginTop: "16px" }}>
                <h3 style={{ fontSize: "15px", fontWeight: 600, margin: "0 0 12px" }}>
                  Send Business Enquiry
                </h3>
                <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                  <div className="sgp-field">
                    <label className="sgp-label" htmlFor="enq-name">
                      Your Name
                    </label>
                    <input
                      id="enq-name"
                      className="sgp-input"
                      value={senderName}
                      onChange={(e) => setSenderName(e.target.value)}
                      placeholder="Full name"
                      required
                    />
                  </div>
                  <div className="sgp-field">
                    <label className="sgp-label" htmlFor="enq-email">
                      Email Address
                    </label>
                    <input
                      id="enq-email"
                      type="email"
                      className="sgp-input"
                      value={senderEmail}
                      onChange={(e) => setSenderEmail(e.target.value)}
                      placeholder="you@example.rw"
                      required
                    />
                  </div>
                  {selectedBusiness.services.length > 0 && (
                    <div className="sgp-field">
                      <label className="sgp-label" htmlFor="enq-service">
                        Service of Interest (Optional)
                      </label>
                      <select
                        id="enq-service"
                        className="sgp-select"
                        value={selectedServiceId}
                        onChange={(e) => setSelectedServiceId(e.target.value)}
                      >
                        <option value="">General Enquiry</option>
                        {selectedBusiness.services.map((srv) => (
                          <option key={srv.id} value={srv.id}>
                            {srv.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div className="sgp-field">
                    <label className="sgp-label" htmlFor="enq-msg">
                      Project or Vehicle Scope
                    </label>
                    <textarea
                      id="enq-msg"
                      className="sgp-textarea"
                      value={enquiryMessage}
                      onChange={(e) => setEnquiryMessage(e.target.value)}
                      placeholder="Share vehicle class, required turnaround, or parts specification..."
                      required
                    />
                  </div>

                  {enquiryFeedback && (
                    <div
                      className={`sgp-alert ${
                        enquiryFeedback.type === "success" ? "sgp-alert-success" : "sgp-alert-error"
                      }`}
                    >
                      {enquiryFeedback.text}
                    </div>
                  )}

                  <button type="submit" className="sgp-btn sgp-btn-primary" disabled={enquiryBusy}>
                    <Send size={15} aria-hidden="true" />
                    {enquiryBusy ? "Sending..." : "Send Enquiry"}
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <p style={{ color: "var(--text-muted)", margin: 0 }}>
              Select a verified business to inspect its services and send an enquiry.
            </p>
          )}
        </aside>
      </div>
    </section>
  );
}
