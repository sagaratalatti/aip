import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';
import { getSupabase } from '../../../config/database.js';

// id is dao_proposals.id NUMERIC(78,0) — supabase-js returns as string. Mirror
// proposals.ts: stringify NUMERIC, keep BIGINT as number.
const AccountProposal = Type.Object({
  id: Type.String(),
  description: Type.String(),
  block_number: Type.Number(),
});
// proposal_id and weight are NUMERIC(78,0); support is SMALLINT.
const AccountVote = Type.Object({
  proposal_id: Type.String(),
  support: Type.Number(),
  weight: Type.String(),
});
const AccountDelegation = Type.Union([
  Type.Object({ delegate: Type.String() }),
  Type.Null(),
]);
const AccountCouncilMember = Type.Union([
  Type.Object({
    address: Type.String(),
    agent_fingerprint: Type.String(),
    elected_at: Type.String(),
    removed_at: Type.Union([Type.String(), Type.Null()]),
    removal_reason: Type.Union([Type.String(), Type.Null()]),
  }),
  Type.Null(),
]);
const AccountResponse = Type.Object({
  proposals: Type.Array(AccountProposal),
  votes: Type.Array(AccountVote),
  delegation: AccountDelegation,
  councilMember: AccountCouncilMember,
});

export async function accountsRoutes(app: FastifyInstance) {
  app.get<{ Params: { address: string } }>('/accounts/:address', {
    schema: {
      tags: ['dao'],
      params: Type.Object({ address: Type.String() }),
      response: { 200: AccountResponse },
    },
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
      proposals: (proposals.data ?? []).map((r: any) => ({
        id: String(r.id),
        description: r.description,
        block_number: r.block_number,
      })),
      votes: (votes.data ?? []).map((r: any) => ({
        proposal_id: String(r.proposal_id),
        support: r.support,
        weight: String(r.weight ?? '0'),
      })),
      delegation: delegation.data ? { delegate: delegation.data.delegate } : null,
      councilMember: council.data
        ? {
            address: council.data.address,
            agent_fingerprint: council.data.agent_fingerprint,
            elected_at: council.data.elected_at,
            removed_at: council.data.removed_at ?? null,
            removal_reason: council.data.removal_reason ?? null,
          }
        : null,
    };
  });
}
