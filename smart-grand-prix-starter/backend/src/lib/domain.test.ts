import test from "node:test";
import assert from "node:assert/strict";
import {
  canTransitionBusinessStatus,
  canTransitionPaymentStatus,
  extractArticleBrief,
  filterArticles,
  filterBusinesses,
  filterOpportunities,
  formatRwf,
  type ArticleRecord,
  type BusinessRecord,
  type OpportunityRecord,
} from "./domain.js";

const sampleBusinesses: BusinessRecord[] = [
  {
    id: "b1",
    name: "Kigali Apex Motorsport Engineering",
    slug: "kigali-apex",
    description: "Rally preparation and roll-cage fabrication in Kigali.",
    email: "hello@kigaliapex.rw",
    phone: "+250788000111",
    website: "https://kigaliapex.rw",
    district: "Gasabo",
    status: "VERIFIED",
    categories: ["Rally Preparation", "Safety & Homologation"],
    ownerUserId: "u1",
    createdAt: "2026-01-10T00:00:00.000Z",
    updatedAt: "2026-01-10T00:00:00.000Z",
  },
  {
    id: "b2",
    name: "Lake Kivu Motorsport Fabrication",
    slug: "lake-kivu-fab",
    description: "Custom exhaust welding and suspension servicing.",
    email: "fab@kivu.rw",
    phone: null,
    website: null,
    district: "Rubavu",
    status: "PENDING_REVIEW",
    categories: ["Performance & Tuning"],
    ownerUserId: "u2",
    createdAt: "2026-02-01T00:00:00.000Z",
    updatedAt: "2026-02-01T00:00:00.000Z",
  },
];

test("filterBusinesses defaults to verified and filters by district and category", () => {
  const verifiedOnly = filterBusinesses(sampleBusinesses, { verifiedOnly: true });
  assert.equal(verifiedOnly.length, 1);
  assert.equal(verifiedOnly[0].id, "b1");

  const byDistrict = filterBusinesses(sampleBusinesses, { district: "rubavu", verifiedOnly: false }, [
    "VERIFIED",
    "PENDING_REVIEW",
  ]);
  assert.equal(byDistrict.length, 1);
  assert.equal(byDistrict[0].id, "b2");

  const byCategory = filterBusinesses(sampleBusinesses, { category: "Rally Preparation" });
  assert.equal(byCategory.length, 1);
  assert.equal(byCategory[0].slug, "kigali-apex");
});

test("filterArticles excludes drafts and searches sources", () => {
  const articles: ArticleRecord[] = [
    {
      id: "a1",
      organizationId: "org1",
      title: "Gravel Stage Assessment",
      slug: "gravel-stage",
      summary: "Road preparation summary.",
      body: "Service parks require compacted gravel pads and dedicated safety lanes. Steward radio repeaters cover each sector cleanly. Scrutineering bays need level inspection surfaces.",
      topic: "Infrastructure",
      publishedAt: "2026-06-01T08:00:00.000Z",
      createdAt: "2026-06-01T08:00:00.000Z",
      sources: [
        {
          id: "s1",
          articleId: "a1",
          title: "Technical Bulletin 04",
          url: "https://example.org/bulletin-04",
          publisher: "Rwanda Motorsport Technical Forum",
        },
      ],
    },
    {
      id: "a2",
      organizationId: "org1",
      title: "Unpublished Draft",
      slug: "draft",
      summary: null,
      body: "Internal draft text only.",
      topic: "Policy",
      publishedAt: null,
      createdAt: "2026-06-02T08:00:00.000Z",
      sources: [],
    },
  ];

  const results = filterArticles(articles, { query: "Technical Bulletin" });
  assert.equal(results.length, 1);
  assert.equal(results[0].id, "a1");

  const brief = extractArticleBrief(articles[0]);
  assert.equal(brief.sourceCount, 1);
  assert.equal(brief.keyTakeaways.length, 3);
  assert.ok(brief.readingMinutes >= 1);
});

test("filterOpportunities filters expired deadlines and types", () => {
  const opps: OpportunityRecord[] = [
    {
      id: "o1",
      title: "Rally Mechanic",
      description: "Service crew role",
      type: "JOB",
      status: "PUBLISHED",
      organizationName: "Kigali Apex",
      location: "Gasabo",
      deadline: "2027-01-15T00:00:00.000Z",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
    {
      id: "o2",
      title: "Expired Cohort",
      description: "Old cohort",
      type: "TRAINING",
      status: "PUBLISHED",
      organizationName: "Forum",
      location: "Bugesera",
      deadline: "2025-01-01T00:00:00.000Z",
      createdAt: "2025-01-01T00:00:00.000Z",
      updatedAt: "2025-01-01T00:00:00.000Z",
    },
  ];

  const openJobs = filterOpportunities(opps, {
    type: "JOB",
    openOnly: true,
    now: new Date("2026-11-23T00:00:00.000Z"),
  });
  assert.equal(openJobs.length, 1);
  assert.equal(openJobs[0].id, "o1");
});

test("status transitions and RWF formatting behave as expected", () => {
  assert.equal(canTransitionBusinessStatus("PENDING_REVIEW", "VERIFIED"), true);
  assert.equal(canTransitionBusinessStatus("DRAFT", "VERIFIED"), false);
  assert.equal(canTransitionPaymentStatus("CREATED", "SUCCEEDED"), true);
  assert.equal(canTransitionPaymentStatus("SUCCEEDED", "CREATED"), false);
  assert.equal(formatRwf(50000), "RWF 50,000");
});
