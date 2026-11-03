import { auditLog } from '../db/schema';
import type { Tx } from '../db/db';

/* Деньги, роли, составы, настройки приватности → audit_log (BACKEND_PLAN §6). */
export async function audit(
  tx: Tx,
  e: { orgId: string | null; actorId: string | null; action: string; target?: string; data?: Record<string, unknown> },
) {
  await tx.insert(auditLog).values({ orgId: e.orgId, actorId: e.actorId, action: e.action, target: e.target, data: e.data ?? {} });
}
