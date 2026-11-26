import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { createSeedDatabase } from "../src/data/seed.js";

const prisma = new PrismaClient();

async function main() {
  const seed = createSeedDatabase();

  for (const roleName of ["ADMIN", "BUSINESS_OWNER", "ISSUER", "MEMBER"]) {
    await prisma.role.upsert({
      where: { name: roleName },
      update: {},
      create: { name: roleName },
    });
  }

  for (const catName of seed.categories) {
    await prisma.businessCategory.upsert({
      where: { name: catName },
      update: {},
      create: { name: catName },
    });
  }

  for (const org of seed.organizations) {
    await prisma.organization.upsert({
      where: { id: org.id },
      update: { name: org.name, description: org.description, website: org.website },
      create: {
        id: org.id,
        name: org.name,
        description: org.description,
        website: org.website,
      },
    });
  }

  for (const biz of seed.businesses) {
    await prisma.business.upsert({
      where: { id: biz.id },
      update: {
        name: biz.name,
        slug: biz.slug,
        description: biz.description,
        email: biz.email,
        phone: biz.phone,
        website: biz.website,
        district: biz.district,
        status: biz.status,
      },
      create: {
        id: biz.id,
        name: biz.name,
        slug: biz.slug,
        description: biz.description,
        email: biz.email,
        phone: biz.phone,
        website: biz.website,
        district: biz.district,
        status: biz.status,
      },
    });

    for (const catName of biz.categories) {
      const cat = await prisma.businessCategory.findUnique({ where: { name: catName } });
      if (cat) {
        await prisma.businessCategoryLink.upsert({
          where: { businessId_categoryId: { businessId: biz.id, categoryId: cat.id } },
          update: {},
          create: { businessId: biz.id, categoryId: cat.id },
        });
      }
    }
  }

  for (const srv of seed.services) {
    await prisma.service.upsert({
      where: { id: srv.id },
      update: { name: srv.name, description: srv.description, isPublished: srv.isPublished },
      create: {
        id: srv.id,
        businessId: srv.businessId,
        name: srv.name,
        description: srv.description,
        isPublished: srv.isPublished,
      },
    });
  }

  for (const art of seed.articles) {
    await prisma.article.upsert({
      where: { id: art.id },
      update: {
        title: art.title,
        summary: art.summary,
        body: art.body,
        publishedAt: art.publishedAt ? new Date(art.publishedAt) : null,
      },
      create: {
        id: art.id,
        organizationId: art.organizationId,
        title: art.title,
        slug: art.slug,
        summary: art.summary,
        body: art.body,
        publishedAt: art.publishedAt ? new Date(art.publishedAt) : null,
      },
    });
    for (const src of art.sources) {
      await prisma.articleSource.upsert({
        where: { id: src.id },
        update: { title: src.title, url: src.url, publisher: src.publisher },
        create: {
          id: src.id,
          articleId: art.id,
          title: src.title,
          url: src.url,
          publisher: src.publisher,
        },
      });
    }
  }

  for (const opp of seed.opportunities) {
    await prisma.opportunity.upsert({
      where: { id: opp.id },
      update: {
        title: opp.title,
        description: opp.description,
        type: opp.type,
        status: opp.status,
      },
      create: {
        id: opp.id,
        title: opp.title,
        description: opp.description,
        type: opp.type,
        status: opp.status,
        organizationName: opp.organizationName,
        location: opp.location,
        deadline: opp.deadline ? new Date(opp.deadline) : null,
      },
    });
  }

  for (const tx of seed.payments) {
    await prisma.paymentTransaction.upsert({
      where: { id: tx.id },
      update: { status: tx.status },
      create: {
        id: tx.id,
        provider: tx.provider,
        providerReference: tx.providerReference,
        userId: tx.userId,
        amountMinor: BigInt(tx.amountMinor),
        currency: tx.currency,
        status: tx.status,
        idempotencyKey: tx.idempotencyKey,
      },
    });
  }

  console.log("Smart Grand Prix MySQL seed completed cleanly.");
}

main()
  .catch((err) => {
    console.error("Failed to seed MySQL database:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
