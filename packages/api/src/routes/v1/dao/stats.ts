import type { FastifyInstance } from 'fastify';
import { getSupabase } from '../../../config/database.js';

export async function statsRoutes(app: FastifyInstance) {
  app.get('/stats', { schema: { tags: ['dao'] } }, async () => {
    const supabase = getSupabase(app.config.SUPABASE_URL, app.config.SUPABASE_SERVICE_KEY);
    const [total, active, council] = await Promise.all([
      supabase.from('dao_proposals').select('id', { count: 'exact', head: true }),
      supabase.from('dao_proposals').select('id', { count: 'exact', head: true }).is('state_cache', null),
      supabase.from('council_members').select('address', { count: 'exact', head: true }).is('removed_at', null),
    ]);
    for (const [name, res] of [
      ['total proposals', total],
      ['active proposals', active],
      ['council size', council],
    ] as const) {
      if (res.error) throw new Error(`[dao-routes] count ${name} failed: ${res.error.message}`);
    }
    return {
      totalProposals: total.count ?? 0,
      activeProposals: active.count ?? 0,
      councilSize: council.count ?? 0,
    };
  });
}
