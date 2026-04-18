import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';
import { getSupabase } from '../../../config/database.js';

// `delegators_count` comes from a Postgres BIGINT (COUNT(*)). Supabase JS may
// return it as either a JS number (small counts) or a string. Hedge with a
// union so strict response validation tolerates either.
const Delegate = Type.Object({
  delegate: Type.String(),
  delegators_count: Type.Union([Type.String(), Type.Number()]),
});
const DelegateListResponse = Type.Object({ rows: Type.Array(Delegate) });

export async function delegatesRoutes(app: FastifyInstance) {
  app.get<{ Querystring: { limit?: number } }>('/delegates/top', {
    schema: {
      tags: ['dao'],
      querystring: Type.Object({ limit: Type.Optional(Type.Number({ default: 10 })) }),
      response: { 200: DelegateListResponse },
    },
  }, async (request) => {
    const supabase = getSupabase(app.config.SUPABASE_URL, app.config.SUPABASE_SERVICE_KEY);
    const { data, error } = await supabase.rpc('dao_top_delegates', { p_limit: request.query.limit ?? 10 });
    if (error) throw new Error(`[dao-routes] rpc dao_top_delegates failed: ${error.message}`);
    return {
      rows: (data ?? []).map((r: any) => ({
        delegate: r.delegate,
        delegators_count: r.delegators_count,
      })),
    };
  });
}
