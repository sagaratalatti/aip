import 'server-only';

import { createServiceClient } from '@/lib/supabase/server';

export type AuditAction =
  | 'invite.created'
  | 'invite.redeemed'
  | 'login.success'
  | 'login.failure'
  | '2fa.setup'
  | '2fa.verified'
  | 'backup_code.used'
  | 'admin.role_changed'
  | 'admin.removed';

/**
 * Write an audit entry.
 *
 * **Metadata contract:** the `metadata` object MUST NOT contain raw secrets,
 * TOTP codes, backup codes, encryption keys, or bearer/session tokens. It is
 * readable by super_admins and will end up in forensic exports. Pass only
 * non-secret context (e.g., the role that changed, the new email, an invite
 * code's last 4 chars).
 *
 * **Failure model:** throws on insert failure so callers fail loudly rather
 * than silently losing an audit event. NOTE: destructive writes in this
 * codebase audit AFTER committing the state change (e.g., invite creation,
 * admin removal, 2FA setup). A thrown audit error therefore returns 500 to
 * the client but the state change has already been persisted — forensic
 * coverage is best-effort, not transactional. To close this gap, wrap the
 * destructive write + audit in a Postgres RPC so they commit atomically.
 */
export async function writeAuditLog(params: {
  actorId: string | null;
  action: AuditAction;
  targetId?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  metadata?: Record<string, unknown>;
}) {
  const supabase = createServiceClient();
  const { error } = await supabase.from('audit_log').insert({
    actor_id: params.actorId,
    action: params.action,
    target_id: params.targetId ?? null,
    ip: params.ip ?? null,
    user_agent: params.userAgent ?? null,
    metadata: params.metadata ?? {},
  });
  if (error) {
    throw new Error(`audit_log insert failed (${params.action}): ${error.message}`);
  }
}
