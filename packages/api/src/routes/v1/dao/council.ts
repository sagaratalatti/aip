import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';
import { getSupabase } from '../../../config/database.js';

export async function councilRoutes(app: FastifyInstance) {
  app.get('/council/members', { schema: { tags: ['dao'] } }, async () => {
    const supabase = getSupabase(app.config.SUPABASE_URL, app.config.SUPABASE_SERVICE_KEY);
    const { data, error } = await supabase
      .from('council_members')
      .select('*')
      .order('elected_at', { ascending: false });
    if (error) throw new Error(`[dao-routes] select council_members failed: ${error.message}`);
    return { rows: data ?? [] };
  });

  app.get<{ Params: { address: string } }>(
    '/council/members/:address',
    {
      schema: { tags: ['dao'], params: Type.Object({ address: Type.String() }) },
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
      return data;
    },
  );
}
