import { db } from "./db";
import type { Prisma } from "@/generated/prisma/client";

export type AuditTx = Prisma.TransactionClient | typeof db;

export async function writeAudit(
  tx: AuditTx,
  actorId: string,
  action: string,
  entityType: string,
  entityId: string,
  before: unknown,
  after: unknown
) {
  await tx.auditLog.create({
    data: {
      actorId,
      action,
      entityType,
      entityId,
      changes: {
        before: before ?? null,
        after: after ?? null,
      } as Prisma.InputJsonValue,
    },
  });
}
