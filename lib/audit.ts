import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";

type AuditInput = {
  userId: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  summary?: string;
  before?: Prisma.InputJsonValue;
  after?: Prisma.InputJsonValue;
};

export function audit(input: AuditInput, tx: Prisma.TransactionClient = prisma) {
  return tx.auditLog.create({ data: input });
}
