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

export async function writeAuditLog(params: {
  actorId: string | null;
  action: AuditAction;
  targetId?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  metadata?: Record<string, unknown>;
}) {
  const supabase = createServiceClient();
  await supabase.from('audit_log').insert({
    actor_id: params.actorId,
    action: params.action,
    target_id: params.targetId ?? null,
    ip: params.ip ?? null,
    user_agent: params.userAgent ?? null,
    metadata: params.metadata ?? {},
  });
}
