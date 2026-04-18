import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';
import { createPublicClient, http } from 'viem';
import { getSupabase } from '../../../config/database.js';

const HealthStream = Type.Object({
  stream: Type.String(),
  last_block: Type.Number(),
});
const HealthResponse = Type.Object({
  chainHeadBlock: Type.Number(),
  lastIndexedBlock: Type.Number(),
  lagBlocks: Type.Number(),
  streams: Type.Array(HealthStream),
});

export async function healthRoutes(app: FastifyInstance) {
  const client = createPublicClient({ transport: http(app.config.RPC_URL) });

  app.get('/health', { schema: { tags: ['dao'], response: { 200: HealthResponse } } }, async () => {
    const head = await client.getBlockNumber();
    const supabase = getSupabase(app.config.SUPABASE_URL, app.config.SUPABASE_SERVICE_KEY);
    const { data, error } = await supabase.from('dao_indexer_state').select('stream, last_block');
    if (error) throw new Error(`[dao-routes] select dao_indexer_state failed: ${error.message}`);
    const rows = data ?? [];
    let lastIndexedBlock = 0;
    if (rows.length > 0) {
      lastIndexedBlock = rows.reduce(
        (m: number, r: any) => Math.min(m, r.last_block),
        Number.MAX_SAFE_INTEGER
      );
    }
    return {
      chainHeadBlock: Number(head),
      lastIndexedBlock,
      lagBlocks: Number(head) - lastIndexedBlock,
      streams: rows.map((r: any) => ({ stream: r.stream, last_block: r.last_block })),
    };
  });
}
