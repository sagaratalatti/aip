import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';
import { ApiError } from '../../../utils/errors.js';

const ActivityParams = Type.Object({
  fingerprint: Type.String({ pattern: '^0x[a-fA-F0-9]{64}$' }),
});

const ActivityQuery = Type.Object({
  offset: Type.Optional(Type.Number({ minimum: 0, default: 0 })),
  limit: Type.Optional(Type.Number({ minimum: 1, maximum: 100, default: 20 })),
  type: Type.Optional(Type.String()),
});

export async function activityRoute(app: FastifyInstance) {
  app.get<{
    Params: { fingerprint: string };
    Querystring: { offset?: number; limit?: number; type?: string };
  }>(
    '/:fingerprint/activity',
    {
      schema: {
        description: "Get an agent's activity log",
        tags: ['agents'],
        params: ActivityParams,
        querystring: ActivityQuery,
      },
    },
    async (request) => {
      const { fingerprint } = request.params;
      const { offset = 0, limit = 20, type } = request.query;

      const supabase = app.agentService['agentRepo']['supabase'];

      let query = supabase
        .from('interactions')
        .select('*', { count: 'exact' })
        .or(`from_fingerprint.eq.${fingerprint},to_fingerprint.eq.${fingerprint}`)
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);

      if (type) {
        query = query.eq('interaction_type', type);
      }

      const { data, count, error } = await query;

      if (error) {
        throw ApiError.internal('Failed to fetch activity');
      }

      return {
        items: (data || []).map((row: Record<string, unknown>) => ({
          id: row.id,
          fromFingerprint: row.from_fingerprint,
          toFingerprint: row.to_fingerprint,
          type: row.interaction_type,
          metadata: row.metadata,
          timestamp: new Date(row.created_at as string).getTime() / 1000,
        })),
        total: count || 0,
        offset,
        limit,
      };
    },
  );
}
