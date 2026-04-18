import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';
import { getSupabase } from '../../../config/database.js';

const StatsResponse = Type.Object({
  totalAgents: Type.Number(),
  kycApproved: Type.Number(),
  kycRejected: Type.Number(),
  kycPending: Type.Number(),
  endorsements: Type.Number(),
  feesCollectedWei: Type.String(),
});

export async function statsRoute(app: FastifyInstance) {
  app.get(
    '/stats',
    {
      schema: {
        description: 'Protocol-level aggregate stats',
        tags: ['agents'],
        response: { 200: StatsResponse },
      },
    },
    async () => {
      const supabase = getSupabase(app.config.SUPABASE_URL, app.config.SUPABASE_SERVICE_KEY);

      const [agentsHead, kycApproved, kycRejected, kycPending, edges, feesRows] = await Promise.all([
        supabase.from('agents').select('*', { head: true, count: 'exact' }),
        supabase.from('agents').select('*', { head: true, count: 'exact' }).gte('kyc_level', 1),
        supabase.from('agents').select('*', { head: true, count: 'exact' }).eq('state', 2),
        supabase.from('agents').select('*', { head: true, count: 'exact' }).eq('kyc_level', 0),
        supabase.from('graph_edges').select('*', { head: true, count: 'exact' }),
        supabase.from('registration_fees').select('amount'),
      ]);

      const feesCollectedWei = (feesRows.data ?? []).reduce<bigint>((acc, row) => {
        try {
          return acc + BigInt(row.amount ?? 0);
        } catch {
          return acc;
        }
      }, 0n);

      return {
        totalAgents: agentsHead.count ?? 0,
        kycApproved: kycApproved.count ?? 0,
        kycRejected: kycRejected.count ?? 0,
        kycPending: kycPending.count ?? 0,
        endorsements: edges.count ?? 0,
        feesCollectedWei: feesCollectedWei.toString(),
      };
    },
  );
}
