import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';
import { getSupabase } from '../../../config/database.js';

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
      return { rows: data ?? [], total: count ?? 0 };
    },
  );

  app.get<{ Params: { id: string } }>(
    '/disputes/:id',
    {
      schema: { tags: ['dao'], params: Type.Object({ id: Type.String() }) },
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
      return { ...data, votes: votes ?? [] };
    },
  );
}
