import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';
import { getSupabase } from '../../../config/database.js';

export async function delegatesRoutes(app: FastifyInstance) {
  app.get<{ Querystring: { limit?: number } }>('/delegates/top', {
    schema: { tags: ['dao'], querystring: Type.Object({ limit: Type.Optional(Type.Number({ default: 10 })) }) },
  }, async (request) => {
    const supabase = getSupabase(app.config.SUPABASE_URL, app.config.SUPABASE_SERVICE_KEY);
    const { data, error } = await supabase.rpc('dao_top_delegates', { p_limit: request.query.limit ?? 10 });
    if (error) throw new Error(`[dao-routes] rpc dao_top_delegates failed: ${error.message}`);
    return { rows: data ?? [] };
  });
}
