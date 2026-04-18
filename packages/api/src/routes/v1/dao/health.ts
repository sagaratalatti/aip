import type { FastifyInstance } from 'fastify';
import { createPublicClient, http } from 'viem';
import { getSupabase } from '../../../config/database.js';

export async function healthRoutes(app: FastifyInstance) {
  app.get('/health', { schema: { tags: ['dao'] } }, async () => {
    const client = createPublicClient({ transport: http(app.config.RPC_URL) });
    const head = await client.getBlockNumber();
    const supabase = getSupabase(app.config.SUPABASE_URL, app.config.SUPABASE_SERVICE_KEY);
    const { data, error } = await supabase.from('dao_indexer_state').select('stream, last_block');
    if (error) throw new Error(`[dao-routes] select dao_indexer_state failed: ${error.message}`);
    const minLast = (data ?? []).reduce((m: number, r: any) => Math.min(m, r.last_block), Number(head));
    return {
      chainHeadBlock: Number(head),
      lastIndexedBlock: minLast,
      lagBlocks: Number(head) - minLast,
      streams: data ?? [],
    };
  });
}
