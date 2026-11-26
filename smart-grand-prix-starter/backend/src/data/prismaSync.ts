import { prisma, getDatabaseStatus } from "../lib/prisma.js";
import type {
  BusinessDocumentRecord,
  BusinessRecord,
  CredentialRecord,
  OpportunityRecord,
  ServiceRecord,
} from "../lib/domain.js";
import type {
  AuditLogRecord,
  EnquiryRecord,
  PaymentTransactionRecord,
  UserRecord,
} from "./seed.js";

function shouldSyncToMysql(): boolean {
  return getDatabaseStatus().connected;
}

export async function syncUserToMysql(user: UserRecord): Promise<void> {
  if (!shouldSyncToMysql()) return;
  try {
    await prisma.user.upsert({
      where: { id: user.id },
      update: {
        email: user.email,
        passwordHash: user.passwordHash,
        fullName: user.fullName,
        phone: user.phone,
        status: user.status,
      },
      create: {
        id: user.id,
        email: user.email,
        passwordHash: user.passwordHash,
        fullName: user.fullName,
        phone: user.phone,
        status: user.status,
      },
    });
    for (const roleName of user.roles) {
      const role = await prisma.role.upsert({
        where: { name: roleName },
        update: {},
        create: { name: roleName },
      });
      await prisma.userRole.upsert({
        where: { userId_roleId: { userId: user.id, roleId: role.id } },
        update: {},
        create: { userId: user.id, roleId: role.id },
      });
    }
  } catch (err) {
    console.warn("[PrismaSync] syncUserToMysql warning:", err);
  }
}

export async function syncBusinessToMysql(biz: BusinessRecord): Promise<void> {
  if (!shouldSyncToMysql()) return;
  try {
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
  } catch (err) {
    console.warn("[PrismaSync] syncBusinessToMysql warning:", err);
  }
}

export async function syncBusinessDocumentToMysql(doc: BusinessDocumentRecord): Promise<void> {
  if (!shouldSyncToMysql()) return;
  try {
    await prisma.businessDocument.create({
      data: {
        id: doc.id,
        businessId: doc.businessId,
        storageKey: doc.storageKey,
        documentType: doc.documentType,
      },
    });
  } catch (err) {
    console.warn("[PrismaSync] syncBusinessDocumentToMysql warning:", err);
  }
}

export async function syncServiceToMysql(service: ServiceRecord): Promise<void> {
  if (!shouldSyncToMysql()) return;
  try {
    await prisma.service.upsert({
      where: { id: service.id },
      update: {
        name: service.name,
        description: service.description,
        isPublished: service.isPublished,
      },
      create: {
        id: service.id,
        businessId: service.businessId,
        name: service.name,
        description: service.description,
        isPublished: service.isPublished,
      },
    });
  } catch (err) {
    console.warn("[PrismaSync] syncServiceToMysql warning:", err);
  }
}

export async function syncEnquiryToMysql(enq: EnquiryRecord): Promise<void> {
  if (!shouldSyncToMysql()) return;
  try {
    await prisma.enquiry.create({
      data: {
        id: enq.id,
        businessId: enq.businessId,
        serviceId: enq.serviceId,
        senderId: enq.senderId,
        senderName: enq.senderName,
        senderEmail: enq.senderEmail,
        message: enq.message,
      },
    });
  } catch (err) {
    console.warn("[PrismaSync] syncEnquiryToMysql warning:", err);
  }
}

export async function syncOpportunityToMysql(opp: OpportunityRecord): Promise<void> {
  if (!shouldSyncToMysql()) return;
  try {
    await prisma.opportunity.upsert({
      where: { id: opp.id },
      update: {
        title: opp.title,
        description: opp.description,
        type: opp.type,
        status: opp.status,
        organizationName: opp.organizationName,
        location: opp.location,
        deadline: opp.deadline ? new Date(opp.deadline) : null,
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
  } catch (err) {
    console.warn("[PrismaSync] syncOpportunityToMysql warning:", err);
  }
}

export async function syncCredentialToMysql(cred: CredentialRecord): Promise<void> {
  if (!shouldSyncToMysql()) return;
  try {
    await prisma.credential.upsert({
      where: { id: cred.id },
      update: {
        status: cred.status,
        privateFileKey: cred.privateFileKey ?? null,
      },
      create: {
        id: cred.id,
        profileId: cred.profileId,
        issuerId: cred.issuerId,
        title: cred.title,
        issuedAt: new Date(cred.issuedAt),
        expiresAt: cred.expiresAt ? new Date(cred.expiresAt) : null,
        status: cred.status,
        privateFileKey: cred.privateFileKey ?? null,
      },
    });
    if (cred.proof) {
      await prisma.credentialProof.upsert({
        where: { credentialId: cred.id },
        update: {
          network: cred.proof.network,
          contractAddress: cred.proof.contractAddress,
          transactionHash: cred.proof.transactionHash,
          contentHash: cred.proof.contentHash,
          anchoredAt: cred.proof.anchoredAt ? new Date(cred.proof.anchoredAt) : null,
        },
        create: {
          id: cred.proof.id,
          credentialId: cred.id,
          network: cred.proof.network,
          contractAddress: cred.proof.contractAddress,
          transactionHash: cred.proof.transactionHash,
          contentHash: cred.proof.contentHash,
          anchoredAt: cred.proof.anchoredAt ? new Date(cred.proof.anchoredAt) : null,
        },
      });
    }
  } catch (err) {
    console.warn("[PrismaSync] syncCredentialToMysql warning:", err);
  }
}

export async function syncPaymentToMysql(tx: PaymentTransactionRecord): Promise<void> {
  if (!shouldSyncToMysql()) return;
  try {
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
  } catch (err) {
    console.warn("[PrismaSync] syncPaymentToMysql warning:", err);
  }
}

export async function syncAuditToMysql(entry: AuditLogRecord): Promise<void> {
  if (!shouldSyncToMysql()) return;
  try {
    await prisma.auditLog.create({
      data: {
        id: entry.id,
        actorId: entry.actorId,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        metadata: (entry.metadata ?? undefined) as object | undefined,
      },
    });
  } catch (err) {
    console.warn("[PrismaSync] syncAuditToMysql warning:", err);
  }
}
