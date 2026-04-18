import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';
import { getSupabase } from '../../../config/database.js';

export async function accountsRoutes(app: FastifyInstance) {
  app.get<{ Params: { address: string } }>('/accounts/:address', {
    schema: { tags: ['dao'], params: Type.Object({ address: Type.String() }) },
  }, async (request) => {
    const addr = request.params.address;
    const supabase = getSupabase(app.config.SUPABASE_URL, app.config.SUPABASE_SERVICE_KEY);
    const [proposals, votes, delegation, council] = await Promise.all([
      supabase.from('dao_proposals').select('id, description, block_number').eq('proposer', addr).limit(50),
      supabase.from('dao_votes').select('proposal_id, support, weight').eq('voter', addr).limit(50),
      supabase.from('dao_delegations').select('delegate').eq('delegator', addr).maybeSingle(),
      supabase.from('council_members').select('*').eq('address', addr).maybeSingle(),
    ]);
    for (const [name, res] of [
      ['dao_proposals', proposals],
      ['dao_votes', votes],
      ['dao_delegations', delegation],
      ['council_members', council],
    ] as const) {
      if (res.error) throw new Error(`[dao-routes] select ${name} failed: ${res.error.message}`);
    }
    return {
      proposals: proposals.data ?? [],
      votes: votes.data ?? [],
      delegation: delegation.data ?? null,
      councilMember: council.data ?? null,
    };
  });
}
