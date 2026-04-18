import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';
import { getSupabase } from '../../../config/database.js';

const Dispute = Type.Object({
  id: Type.Number(),
  subject: Type.String(),
  dispute_type: Type.Number(),
  opener: Type.String(),
  evidence_uri: Type.Union([Type.String(), Type.Null()]),
  opened_at: Type.String(),
  resolved_at: Type.Union([Type.String(), Type.Null()]),
  outcome: Type.Union([Type.Number(), Type.Null()]),
  is_emergency: Type.Boolean(),
});
const DisputeVote = Type.Object({
  dispute_id: Type.Number(),
  voter: Type.String(),
  support: Type.Number(),
  voted_at: Type.String(),
});
const DisputeListResponse = Type.Object({ rows: Type.Array(Dispute), total: Type.Number() });
const DisputeDetailResponse = Type.Intersect([Dispute, Type.Object({ votes: Type.Array(DisputeVote) })]);

function pickDispute(r: any) {
  return {
    id: Number(r.id),
    subject: r.subject,
    dispute_type: r.dispute_type,
    opener: r.opener,
    evidence_uri: r.evidence_uri ?? null,
    opened_at: r.opened_at,
    resolved_at: r.resolved_at ?? null,
    outcome: r.outcome ?? null,
    is_emergency: r.is_emergency,
  };
}

function pickDisputeVote(r: any) {
  return {
    dispute_id: Number(r.dispute_id),
    voter: r.voter,
    // PostgREST returns boolean for `support`; the schema expects number (0/1) for consistency with proposal votes.
    support: typeof r.support === 'boolean' ? (r.support ? 1 : 0) : Number(r.support),
    voted_at: r.voted_at,
  };
}

export async function disputesRoutes(app: FastifyInstance) {
  app.get<{ Querystring: { state?: 'open' | 'resolved'; page?: number; pageSize?: number } }>(
    '/disputes',
    {
      schema: {
        tags: ['dao'],
        querystring: Type.Object({
          state: Type.Optional(Type.Union([Type.Literal('open'), Type.Literal('resolved')])),
          page: Type.Optional(Type.Number({ minimum: 1, default: 1 })),
          pageSize: Type.Optional(Type.Number({ minimum: 1, maximum: 100, default: 25 })),
        }),
        response: { 200: DisputeListResponse },
      },
    },
    async (request) => {
      const page = request.query.page ?? 1;
      const pageSize = request.query.pageSize ?? 25;
      const from = (page - 1) * pageSize;
      const to = from + pageSize - 1;
      const supabase = getSupabase(app.config.SUPABASE_URL, app.config.SUPABASE_SERVICE_KEY);
      let q = supabase
        .from('council_disputes')
        .select('*', { count: 'exact' })
        .order('opened_at', { ascending: false })
        .range(from, to);
      if (request.query.state === 'open') q = q.is('resolved_at', null);
      // PostgREST 3-arg form: negates the 'is' operator → SQL "resolved_at IS NOT NULL".
      if (request.query.state === 'resolved') q = q.not('resolved_at', 'is', null);
      const { data, count, error } = await q;
      if (error) throw new Error(`[dao-routes] select council_disputes failed: ${error.message}`);
      return { rows: (data ?? []).map(pickDispute), total: count ?? 0 };
    },
  );

  app.get<{ Params: { id: string } }>(
    '/disputes/:id',
    {
      schema: {
        tags: ['dao'],
        params: Type.Object({ id: Type.String() }),
        response: { 200: DisputeDetailResponse },
      },
    },
    async (request, reply) => {
      const supabase = getSupabase(app.config.SUPABASE_URL, app.config.SUPABASE_SERVICE_KEY);
      const { data, error } = await supabase
        .from('council_disputes')
        .select('*')
        .eq('id', request.params.id)
        .maybeSingle();
      if (error) throw new Error(`[dao-routes] select council_disputes (detail) failed: ${error.message}`);
      if (!data) return reply.code(404).send({ error: { code: 'not_found', message: 'dispute not found' } });
      const { data: votes, error: votesError } = await supabase
        .from('council_dispute_votes')
        .select('*')
        .eq('dispute_id', request.params.id);
      if (votesError) throw new Error(`[dao-routes] select council_dispute_votes failed: ${votesError.message}`);
      return { ...pickDispute(data), votes: (votes ?? []).map(pickDisputeVote) };
    },
  );
}
