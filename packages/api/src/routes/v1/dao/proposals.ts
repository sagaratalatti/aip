import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';
import { getSupabase } from '../../../config/database.js';

const Proposal = Type.Object({
  id: Type.String(),
  proposer: Type.String(),
  description: Type.String(),
  targets: Type.Array(Type.String()),
  valuesWei: Type.Array(Type.String()),
  calldatas: Type.Array(Type.String()),
  voteStart: Type.Number(),
  voteEnd: Type.Number(),
  eta: Type.Optional(Type.Number()),
  stateCache: Type.Union([Type.Number(), Type.Null()]),
  template: Type.String(),
  templateData: Type.Optional(Type.Unknown()),
  txHash: Type.String(),
  blockNumber: Type.Number(),
});

const ListResponse = Type.Object({ rows: Type.Array(Proposal), total: Type.Number() });

const Vote = Type.Object({
  proposalId: Type.String(),
  voter: Type.String(),
  support: Type.Number(),
  weight: Type.String(),
  reason: Type.Union([Type.String(), Type.Null()]),
  txHash: Type.String(),
  blockNumber: Type.Number(),
});
const VoteListResponse = Type.Object({ rows: Type.Array(Vote), total: Type.Number() });

export async function proposalsRoutes(app: FastifyInstance) {
  app.get<{
    Querystring: { page?: number; pageSize?: number; state?: string; proposer?: string };
  }>(
    '/proposals',
    {
      schema: {
        tags: ['dao'],
        querystring: Type.Object({
          page: Type.Optional(Type.Number({ minimum: 1, default: 1 })),
          pageSize: Type.Optional(Type.Number({ minimum: 1, maximum: 100, default: 25 })),
          state: Type.Optional(Type.String()),
          proposer: Type.Optional(Type.String()),
        }),
        response: { 200: ListResponse },
      },
    },
    async (request) => {
      const page = request.query.page ?? 1;
      const pageSize = request.query.pageSize ?? 25;
      const from = (page - 1) * pageSize;
      const to = from + pageSize - 1;
      const supabase = getSupabase(app.config.SUPABASE_URL, app.config.SUPABASE_SERVICE_KEY);
      let q = supabase
        .from('dao_proposals')
        .select('*', { count: 'exact' })
        .order('block_number', { ascending: false })
        .range(from, to);
      const s = request.query.state;
      if (s !== undefined) {
        if (s === 'open') q = q.is('state_cache', null);
        else if (s === 'queued') q = q.eq('state_cache', 5);
        else if (s === 'executed') q = q.eq('state_cache', 7);
        else if (s === 'defeated') q = q.eq('state_cache', 3);
        else if (s === 'canceled') q = q.eq('state_cache', 2);
        else if (/^\d+$/.test(s)) q = q.eq('state_cache', Number(s));
      }
      if (request.query.proposer) q = q.eq('proposer', request.query.proposer);
      const { data, count, error } = await q;
      if (error) throw new Error(`[dao-routes] select dao_proposals failed: ${error.message}`);
      return {
        rows: (data ?? []).map((r: any) => ({
          id: String(r.id),
          proposer: r.proposer,
          description: r.description,
          targets: r.targets ?? [],
          valuesWei: (r.values_wei ?? []).map(String),
          calldatas: r.calldatas ?? [],
          voteStart: r.vote_start,
          voteEnd: r.vote_end,
          eta: r.eta ?? undefined,
          stateCache: r.state_cache ?? null,
          template: r.template,
          templateData: r.template_data ?? undefined,
          txHash: r.tx_hash,
          blockNumber: r.block_number,
        })),
        total: count ?? 0,
      };
    },
  );

  app.get<{ Params: { id: string } }>(
    '/proposals/:id',
    {
      schema: {
        tags: ['dao'],
        params: Type.Object({ id: Type.String() }),
        response: { 200: Proposal },
      },
    },
    async (request, reply) => {
      const supabase = getSupabase(app.config.SUPABASE_URL, app.config.SUPABASE_SERVICE_KEY);
      const { data, error } = await supabase
        .from('dao_proposals')
        .select('*')
        .eq('id', request.params.id)
        .maybeSingle();
      if (error) throw new Error(`[dao-routes] select dao_proposals (detail) failed: ${error.message}`);
      if (!data) return reply.code(404).send({ error: { code: 'not_found', message: 'proposal not found' } });
      return {
        id: String(data.id),
        proposer: data.proposer,
        description: data.description,
        targets: data.targets ?? [],
        valuesWei: (data.values_wei ?? []).map(String),
        calldatas: data.calldatas ?? [],
        voteStart: data.vote_start,
        voteEnd: data.vote_end,
        eta: data.eta ?? undefined,
        stateCache: data.state_cache ?? null,
        template: data.template,
        templateData: data.template_data ?? undefined,
        txHash: data.tx_hash,
        blockNumber: data.block_number,
      };
    },
  );

  app.get<{ Params: { id: string }; Querystring: { page?: number; pageSize?: number } }>(
    '/proposals/:id/votes',
    {
      schema: {
        tags: ['dao'],
        params: Type.Object({ id: Type.String() }),
        querystring: Type.Object({
          page: Type.Optional(Type.Number({ minimum: 1, default: 1 })),
          pageSize: Type.Optional(Type.Number({ minimum: 1, maximum: 100, default: 50 })),
        }),
        response: { 200: VoteListResponse },
      },
    },
    async (request) => {
      const page = request.query.page ?? 1;
      const pageSize = request.query.pageSize ?? 50;
      const from = (page - 1) * pageSize;
      const to = from + pageSize - 1;
      const supabase = getSupabase(app.config.SUPABASE_URL, app.config.SUPABASE_SERVICE_KEY);
      const { data, count, error } = await supabase
        .from('dao_votes')
        .select('*', { count: 'exact' })
        .eq('proposal_id', request.params.id)
        .order('block_number', { ascending: false })
        .range(from, to);
      if (error) throw new Error(`[dao-routes] select dao_votes failed: ${error.message}`);
      return {
        rows: (data ?? []).map((r: any) => ({
          proposalId: String(r.proposal_id),
          voter: r.voter,
          support: r.support,
          weight: String(r.weight ?? '0'),
          reason: r.reason ?? null,
          txHash: r.tx_hash,
          blockNumber: r.block_number,
        })),
        total: count ?? 0,
      };
    },
  );
}
