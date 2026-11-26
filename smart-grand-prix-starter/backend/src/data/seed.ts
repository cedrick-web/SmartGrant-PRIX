import {
  type ArticleRecord,
  type BusinessDocumentRecord,
  type BusinessRecord,
  type CredentialRecord,
  type OpportunityRecord,
  type PaymentStatus,
  type RoleName,
  type ServiceRecord,
  type SessionRecord,
  type UserStatus,
} from "../lib/domain.js";
import { computeSha256 } from "../lib/security.js";

export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  fullName: string;
  phone: string | null;
  status: UserStatus;
  roles: RoleName[];
  createdAt: string;
  updatedAt: string;
}

export interface EnquiryRecord {
  id: string;
  businessId: string;
  serviceId: string | null;
  senderId: string | null;
  senderName: string;
  senderEmail: string;
  message: string;
  status: "NEW" | "REVIEWED" | "RESPONDED";
  createdAt: string;
}

export interface ApplicationRecord {
  id: string;
  opportunityId: string;
  userId: string;
  applicantName: string;
  applicantEmail: string;
  coverMessage: string | null;
  status: "SUBMITTED" | "SHORTLISTED" | "ACCEPTED" | "DECLINED";
  createdAt: string;
}

export interface ProfessionalProfileRecord {
  id: string;
  userId: string;
  fullName: string;
  headline: string | null;
  biography: string | null;
  skills: string | null;
  district: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OrganizationRecord {
  id: string;
  name: string;
  description: string | null;
  website: string | null;
  focusArea: string;
  createdAt: string;
}

export interface PaymentTransactionRecord {
  id: string;
  provider: string;
  providerReference: string | null;
  userId: string | null;
  purpose: string;
  amountMinor: number;
  feeMinor?: number;
  settlementReference?: string | null;
  s2sVerifiedAt?: string | null;
  currency: string;
  status: PaymentStatus;
  idempotencyKey: string;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentWebhookRecord {
  id: string;
  provider: string;
  providerEventId: string;
  payloadHash: string;
  processedAt: string | null;
  receivedAt: string;
}

export interface AuditLogRecord {
  id: string;
  actorId: string | null;
  actorEmail: string | null;
  action: string;
  entityType: string;
  entityId: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface DatabaseState {
  adminClaim: {
    claimed: boolean;
    claimedByUserId: string | null;
    claimedAt: string | null;
  };
  users: UserRecord[];
  sessions: SessionRecord[];
  categories: string[];
  districts: string[];
  businesses: BusinessRecord[];
  businessDocuments: BusinessDocumentRecord[];
  services: ServiceRecord[];
  enquiries: EnquiryRecord[];
  organizations: OrganizationRecord[];
  articles: ArticleRecord[];
  opportunities: OpportunityRecord[];
  applications: ApplicationRecord[];
  profiles: ProfessionalProfileRecord[];
  credentials: CredentialRecord[];
  payments: PaymentTransactionRecord[];
  webhooks: PaymentWebhookRecord[];
  auditLogs: AuditLogRecord[];
}

export function createSeedDatabase(): DatabaseState {
  const now = "2026-10-15T09:00:00.000Z";

  const cred1Payload = JSON.stringify({
    holderName: "Jean Bosco Habimana",
    issuerName: "Rwanda Motorsport Technical Forum",
    title: "Level 2 Rally Scrutineering & Roll-Cage Inspector",
    issuedAt: "2026-04-12T00:00:00.000Z",
  });
  const cred2Payload = JSON.stringify({
    holderName: "Aline Uwase Mukamana",
    issuerName: "East African Rally Safety Observatory",
    title: "Stage Safety & Radio Control Marshal Lead",
    issuedAt: "2026-06-20T00:00:00.000Z",
  });
  const cred3Payload = JSON.stringify({
    holderName: "Eric Nshimiyimana",
    issuerName: "Kigali Polytech Motorsport Engineering Desk",
    title: "ECU Telemetry Calibration & Harness Diagnostics Certificate",
    issuedAt: "2026-08-05T00:00:00.000Z",
  });

  return {
    adminClaim: {
      claimed: false,
      claimedByUserId: null,
      claimedAt: null,
    },
    users: [],
    sessions: [],
    businessDocuments: [],
    categories: [
      "Rally Preparation",
      "Performance & Tuning",
      "Diagnostics & Telemetry",
      "Parts & Tyres",
      "Safety & Homologation",
      "Track & Karting Operations",
      "Logistics & Transport",
    ],
    districts: [
      "Gasabo",
      "Kicukiro",
      "Nyarugenge",
      "Bugesera",
      "Musanze",
      "Rubavu",
      "Rwamagana",
    ],
    businesses: [
      {
        id: "biz-kigali-apex",
        name: "Kigali Apex Motorsport Engineering",
        slug: "kigali-apex-motorsport-engineering",
        description:
          "Full-service gravel and tarmac rally preparation workshop in Gasabo offering FIA-specification roll-cage fabrication, suspension rebuilds, and pre-event scrutineering readiness.",
        email: "engineering@kigaliapex.rw",
        phone: "+250 788 310 420",
        website: "https://kigaliapex.rw",
        district: "Gasabo",
        status: "VERIFIED",
        categories: ["Rally Preparation", "Safety & Homologation"],
        ownerUserId: null,
        createdAt: "2026-02-14T10:00:00.000Z",
        updatedAt: now,
      },
      {
        id: "biz-nyabugogo-ecu",
        name: "Nyabugogo Precision Diagnostics & ECU",
        slug: "nyabugogo-precision-diagnostics-ecu",
        description:
          "Standalone ECU mapping, motorsport wiring looms, and chassis data-logging support for circuit, rally, and endurance teams operating across Rwanda.",
        email: "telemetry@nyabugogoprecision.rw",
        phone: "+250 788 441 890",
        website: "https://nyabugogoprecision.rw",
        district: "Nyarugenge",
        status: "VERIFIED",
        categories: ["Diagnostics & Telemetry", "Performance & Tuning"],
        ownerUserId: null,
        createdAt: "2026-03-04T08:30:00.000Z",
        updatedAt: now,
      },
      {
        id: "biz-kicukiro-tyre",
        name: "Kicukiro Pit & Tyre Supply",
        slug: "kicukiro-pit-and-tyre-supply",
        description:
          "Verified importer and fitting bay for reinforced gravel rally tyres, high-temperature brake fluids, fire suppression kits, and homologated crew apparel.",
        email: "orders@kicukiropit.rw",
        phone: "+250 788 552 104",
        website: "https://kicukiropit.rw",
        district: "Kicukiro",
        status: "VERIFIED",
        categories: ["Parts & Tyres", "Safety & Homologation"],
        ownerUserId: null,
        createdAt: "2026-03-22T11:15:00.000Z",
        updatedAt: now,
      },
      {
        id: "biz-bugesera-kart",
        name: "Bugesera Track & Karting Support",
        slug: "bugesera-track-and-karting-support",
        description:
          "Kart chassis laser alignment, marshal radio repeater kits, timing transponder rentals, and trackside pit-lane operations based in Bugesera District.",
        email: "ops@bugeseratrack.rw",
        phone: "+250 788 609 332",
        website: "https://bugeseratrack.rw",
        district: "Bugesera",
        status: "VERIFIED",
        categories: ["Track & Karting Operations", "Diagnostics & Telemetry"],
        ownerUserId: null,
        createdAt: "2026-04-19T14:20:00.000Z",
        updatedAt: now,
      },
      {
        id: "biz-virunga-logistics",
        name: "Virunga Rally Logistics & Fabrication",
        slug: "virunga-rally-logistics-and-fabrication",
        description:
          "Enclosed car transport trailers, alloy sump-guard fabrication, and rapid northern-corridor service-park recovery teams stationed in Musanze.",
        email: "dispatch@virungarally.rw",
        phone: "+250 788 712 908",
        website: "https://virungarally.rw",
        district: "Musanze",
        status: "VERIFIED",
        categories: ["Logistics & Transport", "Rally Preparation"],
        ownerUserId: null,
        createdAt: "2026-05-08T09:45:00.000Z",
        updatedAt: now,
      },
      {
        id: "biz-kivu-fabrication",
        name: "Lake Kivu Motorsport Fabrication",
        slug: "lake-kivu-motorsport-fabrication",
        description:
          "TIG-welded stainless exhaust manifolds, custom intercooler piping, and gravel damper servicing in Rubavu. Pending platform directory verification.",
        email: "workshop@kivufabrication.rw",
        phone: "+250 788 830 214",
        website: "https://kivufabrication.rw",
        district: "Rubavu",
        status: "PENDING_REVIEW",
        categories: ["Performance & Tuning", "Rally Preparation"],
        ownerUserId: null,
        createdAt: "2026-10-02T16:10:00.000Z",
        updatedAt: now,
      },
    ],
    services: [
      {
        id: "srv-1",
        businessId: "biz-kigali-apex",
        name: "Multi-Point Chromoly Roll-Cage Fabrication",
        description: "TIG-welded CDS/4130 roll structures built to Appendix J dimensional tolerances with weld inspection dossiers.",
        isPublished: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "srv-2",
        businessId: "biz-kigali-apex",
        name: "Gravel Damper Dyno & Corner-Weight Setup",
        description: "Pre-stage damper valving checks, ride-height balancing, and camber/toe geometry calibration.",
        isPublished: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "srv-3",
        businessId: "biz-nyabugogo-ecu",
        name: "Motorsport Wiring Harness & Sensor Looms",
        description: "Mil-spec DR-25 motorsport looms with Deutsch autosport connectors and wheel-speed sensor integration.",
        isPublished: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "srv-4",
        businessId: "biz-nyabugogo-ecu",
        name: "ECU Calibration & Telemetry Logging Review",
        description: "Post-stage throttle, boost, AFR, and oil-pressure trace analysis to prevent engine thermal fade at altitude.",
        isPublished: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "srv-5",
        businessId: "biz-kicukiro-tyre",
        name: "Competition Gravel & Tarmac Tyre Supply",
        description: "Reinforced sidewall rally compounds stocked in 15-inch and 18-inch fitments with trackside bead-seating.",
        isPublished: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "srv-6",
        businessId: "biz-bugesera-kart",
        name: "Kart Chassis Laser Alignment & Timing Rental",
        description: "Four-stroke and Rotax kart frame straightening plus sector transponder timing packs for academy days.",
        isPublished: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "srv-7",
        businessId: "biz-virunga-logistics",
        name: "Enclosed Rally Car Transport & Service Park Rig",
        description: "Kigali–Musanze–Bugesera flat-bed & covered trailer logistics with 6kVA service tent power units.",
        isPublished: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "srv-8",
        businessId: "biz-kivu-fabrication",
        name: "Custom Stainless Exhaust & Skid-Plate Welding",
        description: "6mm 5083 alloy sump protection plates and Mandrel-bent exhaust routing for rocky special stages.",
        isPublished: true,
        createdAt: now,
        updatedAt: now,
      },
    ],
    enquiries: [
      {
        id: "enq-seed-1",
        businessId: "biz-kigali-apex",
        serviceId: "srv-1",
        senderId: null,
        senderName: "Claude Mugisha",
        senderEmail: "claude.mugisha@example.rw",
        message: "Requesting scheduling availability and lead time for an N4 rally chassis roll-cage inspection ahead of the dry-season calendar.",
        status: "REVIEWED",
        createdAt: "2026-10-10T11:20:00.000Z",
      },
    ],
    organizations: [
      {
        id: "org-rmtf",
        name: "Rwanda Motorsport Technical Forum",
        description: "Independent engineering working group publishing scrutineering checklists, garage standards, and homologation advisories.",
        website: "https://example.org/rmtf",
        focusArea: "Technical Standards & Scrutineering",
        createdAt: now,
      },
      {
        id: "org-kamg",
        name: "Kigali Automotive & Mobility Guild",
        description: "Industry trade network connecting independent workshops, parts importers, and diagnostic labs across Kigali.",
        website: "https://example.org/kamg",
        focusArea: "Supply Chain & Workshop Commerce",
        createdAt: now,
      },
      {
        id: "org-earso",
        name: "East African Rally Safety Observatory",
        description: "Regional stage-safety research body documenting spectator zone barriers, radio telemetry, and marshal training metrics.",
        website: "https://example.org/earso",
        focusArea: "Stage Safety & Marshal Operations",
        createdAt: now,
      },
      {
        id: "org-kpmed",
        name: "Kigali Polytech Motorsport Engineering Desk",
        description: "Vocational and university applied mechanics initiative supporting apprenticeships for Rwandan automotive technicians.",
        website: "https://example.org/kpmed",
        focusArea: "Talent & Vocational Training",
        createdAt: now,
      },
    ],
    articles: [
      {
        id: "art-1",
        organizationId: "org-rmtf",
        title: "Rwanda Gravel Stage Infrastructure & Service-Park Readiness Assessment",
        slug: "rwanda-gravel-stage-infrastructure-service-park-readiness",
        summary:
          "Field engineering benchmark evaluating compacted gravel surface stability, drainage gradients, and service-bay safety corridors across Rwanda's eastern and northern corridors.",
        body:
          "Compacted laterite stages across Bugesera and Rwamagana sustain high lateral tyre loads when surface moisture drops below 6 percent. Independent technical inspections carried out ahead of regional rally weekends highlight three decisive factors for reliable service-park operations. First, dedicated 8-metre pit service lanes with impermeable spill-containment mats prevent lubricant contamination during 30-minute flexi-service windows. Second, elevated VHF/UHF radio repeater placement along ridge lines maintains uninterrupted stage-control telemetry across undulating terrain. Third, level concrete scrutineering pads allow corner-weight scales and ride-height gauges to verify technical compliance without suspension preload errors.",
        topic: "Infrastructure",
        publishedAt: "2026-10-12T08:00:00.000Z",
        createdAt: "2026-10-12T08:00:00.000Z",
        sources: [
          {
            id: "src-1",
            articleId: "art-1",
            title: "East African Stage Surface & Service Park Engineering Field Note 2026",
            url: "https://www.fia.com/regulation/category/99",
            publisher: "Rwanda Motorsport Technical Forum / Public Appendix J Reference",
          },
          {
            id: "src-2",
            articleId: "art-1",
            title: "Bugesera Corridor Roadway & Drainage Specification Summary",
            url: "https://www.rtda.gov.rw",
            publisher: "Public Infrastructure Reference Index",
          },
        ],
      },
      {
        id: "art-2",
        organizationId: "org-earso",
        title: "Technical Homologation & Scrutineering Pathways for National Rally Entrants",
        slug: "technical-homologation-scrutineering-pathways-rwanda",
        summary:
          "Practical breakdown of roll-cage documentation, fire-extinguisher expiry checks, and seat/harness mounting rules for local teams preparing entries.",
        body:
          "Teams entering regional rally events frequently encounter avoidable delays during pre-event scrutineering due to incomplete weld certificates or expired safety equipment tags. Standardizing pre-event workshop checklists cuts scrutineering re-inspection rates significantly. Key requirements include verifying 6-point harness anchor angles within 20 degrees of horizontal, confirming dual-circuit fire suppression pressure gauges sit in the green zone, and keeping traceable material certificates for any locally fabricated chromoly roll-cage sections. Independent garages listed in the Smart Grand Prix Business Directory increasingly bundle mock scrutineering audits two weeks before event week.",
        topic: "Regulations & Safety",
        publishedAt: "2026-10-04T09:30:00.000Z",
        createdAt: "2026-10-04T09:30:00.000Z",
        sources: [
          {
            id: "src-3",
            articleId: "art-2",
            title: "FIA Appendix J Safety Equipment & Cage Standards Portal",
            url: "https://www.fia.com/regulation/category/123",
            publisher: "International Sporting Technical Reference",
          },
          {
            id: "src-4",
            articleId: "art-2",
            title: "Regional Marshal & Scrutineering Readiness Checklist",
            url: "https://www.fia.com/safety",
            publisher: "East African Rally Safety Observatory",
          },
        ],
      },
      {
        id: "art-3",
        organizationId: "org-kamg",
        title: "Kigali Motorsport Supply Chain: Lead Times for Competition Tyres & Fluids",
        slug: "kigali-motorsport-supply-chain-tyres-fluids",
        summary:
          "Procurement benchmarking on landed lead times, bonded warehouse stock, and consolidated air-freight options for Kigali-based service crews.",
        body:
          "Specialist motorsport consumables—particularly reinforced gravel rally tyres, sintered brake pads, and high-boiling-point racing brake fluids—historically required 4 to 6 weeks of individual air-freight lead time into Kigali. Consolidated guild purchasing across six Kigali workshops has demonstrated how pooled quarterly shipments can trim landed unit freight costs by up to 22 percent while maintaining fresh compound rotation. Local distributors in Kicukiro and Nyarugenge now maintain temperature-controlled storage racks so compounds avoid UV degradation prior to competition weekends.",
        topic: "Supply Chain",
        publishedAt: "2026-09-21T11:00:00.000Z",
        createdAt: "2026-09-21T11:00:00.000Z",
        sources: [
          {
            id: "src-5",
            articleId: "art-3",
            title: "Rwanda Trade & Customs Automotive Import Guidelines",
            url: "https://www.rra.gov.rw",
            publisher: "Kigali Automotive & Mobility Guild Brief",
          },
        ],
      },
      {
        id: "art-4",
        organizationId: "org-kpmed",
        title: "Training Pipeline for Race Mechanics, Scrutineers & Volunteer Marshals",
        slug: "training-pipeline-race-mechanics-scrutineers-marshals",
        summary:
          "How vocational automotive institutes and independent motorsport garages are structuring 12-week trackside apprenticeship cohorts.",
        body:
          "Developing Rwanda's motorsport economy depends on skilled human capital beyond drivers alone: race mechanics, automotive electricians, scrutineers, and stage marshals. Structured 12-week apprenticeship tracks pair classroom diagnostics—covering CAN-bus fault tracing, torque-spec discipline, and hydraulic brake bleeding—with supervised weekend service-park shifts. Graduates earn verifiable competency records anchored by participating technical training institutions, creating transparent hiring signals for regional motorsport teams and commercial performance workshops.",
        topic: "Talent & Training",
        publishedAt: "2026-09-10T07:45:00.000Z",
        createdAt: "2026-09-10T07:45:00.000Z",
        sources: [
          {
            id: "src-6",
            articleId: "art-4",
            title: "Rwanda TVET Automotive Curriculum Framework Reference",
            url: "https://www.rtb.gov.rw",
            publisher: "Kigali Polytech Motorsport Engineering Desk",
          },
        ],
      },
    ],
    opportunities: [
      {
        id: "opp-1",
        title: "Senior Rally Preparation Mechanic",
        description:
          "Lead drivetrain rebuilds, suspension setups, and timed 30-minute service-park repairs for competition rally entries in Kigali and regional rounds.",
        type: "JOB",
        status: "PUBLISHED",
        organizationName: "Kigali Apex Motorsport Engineering",
        location: "Gasabo, Kigali",
        deadline: "2027-02-28T23:59:00.000Z",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "opp-2",
        title: "Trackside Telemetry & Data Analyst Intern",
        description:
          "Six-month paid placement assisting calibration engineers with ECU log exports, sensor diagnostics, and tyre temperature mapping.",
        type: "INTERNSHIP",
        status: "PUBLISHED",
        organizationName: "Nyabugogo Precision Diagnostics & ECU",
        location: "Nyarugenge, Kigali",
        deadline: "2027-01-30T23:59:00.000Z",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "opp-3",
        title: "Stage Safety & Scrutineering Operations Cohort",
        description:
          "Intensive 4-week weekend certification workshop covering fire response, radio dispatch protocol, and pre-stage technical inspection.",
        type: "TRAINING",
        status: "PUBLISHED",
        organizationName: "East African Rally Safety Observatory",
        location: "Bugesera, Eastern Province",
        deadline: "2027-03-15T23:59:00.000Z",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "opp-4",
        title: "Automotive Electrical & Harness Technician",
        description:
          "Build custom motorsport sensor harnesses, diagnose alternator charging faults, and maintain pit telemetry kits.",
        type: "JOB",
        status: "PUBLISHED",
        organizationName: "Kicukiro Pit & Tyre Supply",
        location: "Kicukiro, Kigali",
        deadline: "2027-02-15T23:59:00.000Z",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "opp-5",
        title: "Service Park Logistics & Fleet Operations Intern",
        description:
          "Coordinate trailer dispatch schedules, spare parts manifests, and northern-corridor service-bay allocations.",
        type: "INTERNSHIP",
        status: "PUBLISHED",
        organizationName: "Virunga Rally Logistics & Fabrication",
        location: "Musanze, Northern Province",
        deadline: "2027-03-01T23:59:00.000Z",
        createdAt: now,
        updatedAt: now,
      },
    ],
    applications: [],
    profiles: [],
    credentials: [
      {
        id: "cred-1",
        profileId: "prof-seed-1",
        holderName: "Jean Bosco Habimana",
        issuerId: "org-rmtf",
        issuerName: "Rwanda Motorsport Technical Forum",
        title: "Level 2 Rally Scrutineering & Roll-Cage Inspector",
        issuedAt: "2026-04-12T00:00:00.000Z",
        expiresAt: "2028-04-12T00:00:00.000Z",
        status: "ISSUED",
        createdAt: "2026-04-12T09:00:00.000Z",
        proof: {
          id: "proof-1",
          credentialId: "cred-1",
          network: "polygon-amoy-testnet",
          contractAddress: "0x0000000000000000000000000000000000000sgp",
          transactionHash: "0x8a9c4e120f7b3a91d542e6c09f11a4b823c77e12d4f90a21c3",
          contentHash: computeSha256(cred1Payload),
          anchoredAt: "2026-04-12T09:05:00.000Z",
        },
      },
      {
        id: "cred-2",
        profileId: "prof-seed-2",
        holderName: "Aline Uwase Mukamana",
        issuerId: "org-earso",
        issuerName: "East African Rally Safety Observatory",
        title: "Stage Safety & Radio Control Marshal Lead",
        issuedAt: "2026-06-20T00:00:00.000Z",
        expiresAt: "2028-06-20T00:00:00.000Z",
        status: "ISSUED",
        createdAt: "2026-06-20T10:00:00.000Z",
        proof: {
          id: "proof-2",
          credentialId: "cred-2",
          network: "polygon-amoy-testnet",
          contractAddress: "0x0000000000000000000000000000000000000sgp",
          transactionHash: "0x3f7b119d04e2a8c67109b4e2f811d3a654c890e21b77c409aa",
          contentHash: computeSha256(cred2Payload),
          anchoredAt: "2026-06-20T10:04:00.000Z",
        },
      },
      {
        id: "cred-3",
        profileId: "prof-seed-3",
        holderName: "Eric Nshimiyimana",
        issuerId: "org-kpmed",
        issuerName: "Kigali Polytech Motorsport Engineering Desk",
        title: "ECU Telemetry Calibration & Harness Diagnostics Certificate",
        issuedAt: "2026-08-05T00:00:00.000Z",
        expiresAt: null,
        status: "ISSUED",
        createdAt: "2026-08-05T14:00:00.000Z",
        proof: {
          id: "proof-3",
          credentialId: "cred-3",
          network: "hash-only-registry",
          contractAddress: null,
          transactionHash: null,
          contentHash: computeSha256(cred3Payload),
          anchoredAt: "2026-08-05T14:02:00.000Z",
        },
      },
    ],
    payments: [
      {
        id: "pay-seed-1",
        provider: "rwanda-sandbox-momo",
        providerReference: "SGP-MOMO-20261001",
        userId: null,
        purpose: "Verified Business Listing Annual Review Fee",
        amountMinor: 50000,
        currency: "RWF",
        status: "SUCCEEDED",
        idempotencyKey: "seed-listing-fee-001",
        createdAt: "2026-10-01T10:00:00.000Z",
        updatedAt: "2026-10-01T10:01:00.000Z",
      },
      {
        id: "pay-seed-2",
        provider: "rwanda-sandbox-card",
        providerReference: "SGP-CARD-20261011",
        userId: null,
        purpose: "Stage Safety & Scrutineering Cohort Seat Deposit",
        amountMinor: 35000,
        currency: "RWF",
        status: "PENDING",
        idempotencyKey: "seed-training-deposit-002",
        createdAt: "2026-10-11T15:30:00.000Z",
        updatedAt: "2026-10-11T15:30:00.000Z",
      },
    ],
    webhooks: [],
    auditLogs: [
      {
        id: "aud-seed-1",
        actorId: null,
        actorEmail: "system@smartgrandprix.rw",
        action: "PLATFORM_INITIALIZED",
        entityType: "System",
        entityId: "smart-grand-prix",
        metadata: {
          market: "Rwanda",
          modules: ["BusinessDirectory", "MotorsportIntelligence", "TalentCredentials", "PaymentsSandbox"],
        },
        createdAt: now,
      },
      {
        id: "aud-seed-2",
        actorId: null,
        actorEmail: "system@smartgrandprix.rw",
        action: "BUSINESS_SUBMITTED_FOR_REVIEW",
        entityType: "Business",
        entityId: "biz-kivu-fabrication",
        metadata: { name: "Lake Kivu Motorsport Fabrication", district: "Rubavu" },
        createdAt: "2026-10-02T16:10:00.000Z",
      },
    ],
  };
}
