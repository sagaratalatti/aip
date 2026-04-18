import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';
import { getSupabase } from '../../../config/database.js';

const CouncilMember = Type.Object({
  address: Type.String(),
  agent_fingerprint: Type.String(),
  elected_at: Type.String(),
  removed_at: Type.Union([Type.String(), Type.Null()]),
  removal_reason: Type.Union([Type.String(), Type.Null()]),
});
const CouncilMemberListResponse = Type.Object({ rows: Type.Array(CouncilMember) });

function pickCouncilMember(r: any) {
  return {
    address: r.address,
    agent_fingerprint: r.agent_fingerprint,
    elected_at: r.elected_at,
    removed_at: r.removed_at ?? null,
    removal_reason: r.removal_reason ?? null,
  };
}

export async function councilRoutes(app: FastifyInstance) {
  app.get(
    '/council/members',
    {
      schema: {
        tags: ['dao'],
        response: { 200: CouncilMemberListResponse },
      },
    },
    async () => {
      const supabase = getSupabase(app.config.SUPABASE_URL, app.config.SUPABASE_SERVICE_KEY);
      const { data, error } = await supabase
        .from('council_members')
        .select('*')
        .order('elected_at', { ascending: false });
      if (error) throw new Error(`[dao-routes] select council_members failed: ${error.message}`);
      return { rows: (data ?? []).map(pickCouncilMember) };
    },
  );

  app.get<{ Params: { address: string } }>(
    '/council/members/:address',
    {
      schema: {
        tags: ['dao'],
        params: Type.Object({ address: Type.String() }),
        response: { 200: CouncilMember },
      },
    },
    async (request, reply) => {
      const supabase = getSupabase(app.config.SUPABASE_URL, app.config.SUPABASE_SERVICE_KEY);
      const { data, error } = await supabase
        .from('council_members')
        .select('*')
        .eq('address', request.params.address)
        .maybeSingle();
      if (error) throw new Error(`[dao-routes] select council_members (detail) failed: ${error.message}`);
      if (!data) return reply.code(404).send({ error: { code: 'not_found', message: 'member not found' } });
      return pickCouncilMember(data);
    },
  );
}
