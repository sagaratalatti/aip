import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';
import { getSupabase } from '../../../config/database.js';

const StatsResponse = Type.Object({
  totalProposals: Type.Number(),
  openProposals: Type.Number(),
  councilSize: Type.Number(),
});

export async function statsRoutes(app: FastifyInstance) {
  app.get('/stats', { schema: { tags: ['dao'], response: { 200: StatsResponse } } }, async () => {
    const supabase = getSupabase(app.config.SUPABASE_URL, app.config.SUPABASE_SERVICE_KEY);
    // "open" = state_cache not yet written to a terminal state (Canceled=2, Defeated=3, Executed=7).
    // Indexer only writes state_cache on Queued/Executed/Canceled, so NULL covers Pending/Active/Succeeded/Expired too.
    const [total, open, council] = await Promise.all([
      supabase.from('dao_proposals').select('id', { count: 'exact', head: true }),
      supabase.from('dao_proposals').select('id', { count: 'exact', head: true }).is('state_cache', null),
      supabase.from('council_members').select('address', { count: 'exact', head: true }).is('removed_at', null),
    ]);
    for (const [name, res] of [
      ['total proposals', total],
      ['open proposals', open],
      ['council size', council],
    ] as const) {
      if (res.error) throw new Error(`[dao-routes] count ${name} failed: ${res.error.message}`);
    }
    return {
      totalProposals: total.count ?? 0,
      openProposals: open.count ?? 0,
      councilSize: council.count ?? 0,
    };
  });
}
