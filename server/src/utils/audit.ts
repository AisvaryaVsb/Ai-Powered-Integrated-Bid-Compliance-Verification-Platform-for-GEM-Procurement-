import { prisma } from '../db/prisma.js';

export interface AuditInput {
  userId?: string | null;
  userEmail?: string | null;
  userRole?: string | null;
  action: string;
  module: string;
  entityType: string;
  entityId?: string | null;
  details?: Record<string, unknown>;
  ipAddress?: string | null;
}

export async function logAudit(input: AuditInput): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        userId: input.userId || null,
        userEmail: input.userEmail || null,
        userRole: input.userRole || null,
        action: input.action,
        module: input.module,
        entityType: input.entityType,
        entityId: input.entityId || null,
        detailsJson: (input.details as object) ?? undefined,
        ipAddress: input.ipAddress || null,
      },
    });
  } catch (err) {
    console.error('[AuditLog] Failed to write audit entry:', err);
  }
}

export async function createNotification(params: {
  userId: string;
  title: string;
  message: string;
  type?: 'INFO' | 'SUCCESS' | 'WARNING' | 'ALERT';
  module?: string;
  entityId?: string;
}): Promise<void> {
  try {
    await prisma.notification.create({
      data: {
        userId: params.userId,
        title: params.title,
        message: params.message,
        type: params.type || 'INFO',
        module: params.module,
        entityId: params.entityId,
      },
    });
  } catch (err) {
    console.error('[Notification] Failed to create notification:', err);
  }
}
