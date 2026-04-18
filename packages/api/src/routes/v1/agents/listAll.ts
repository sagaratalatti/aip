import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';
import { getSupabase } from '../../../config/database.js';

const AgentRow = Type.Object({
  did: Type.String(),
  owner: Type.String(),
  kycScore: Type.Number(),
  reputation: Type.Number(),
  rank: Type.Number(),
  name: Type.Optional(Type.String()),
  status: Type.String(),
  registeredAt: Type.String(),
});

const Response = Type.Object({
  rows: Type.Array(AgentRow),
  total: Type.Number(),
});

const STATE_LABEL: Record<number, string> = { 0: 'active', 1: 'inactive', 2: 'suspended', 3: 'dead' };

export async function listAllRoute(app: FastifyInstance) {
  app.get<{ Params: { fingerprint: string } }>(
    '/summary/:fingerprint',
    {
      schema: {
        description: 'Agent summary by fingerprint (admin)',
        tags: ['agents'],
        params: Type.Object({ fingerprint: Type.String() }),
        response: { 200: AgentRow, 404: Type.Object({ error: Type.Object({ code: Type.String(), message: Type.String() }) }) },
      },
    },
    async (request, reply) => {
      const fp = request.params.fingerprint.startsWith('0x')
        ? request.params.fingerprint
        : `0x${request.params.fingerprint}`;
      const supabase = getSupabase(app.config.SUPABASE_URL, app.config.SUPABASE_SERVICE_KEY);
      const { data } = await supabase
        .from('agents')
        .select('fingerprint, owner_did, kyc_score, reputation_score, state, created_at, metadata')
        .eq('fingerprint', fp)
        .single();
      if (!data) return reply.code(404).send({ error: { code: 'not_found', message: 'agent not found' } });
      const meta = (data.metadata as { name?: string; reputation?: number; rank?: number } | null) ?? null;
      return {
        did: `did:aip:${data.fingerprint}`,
        owner: data.owner_did,
        kycScore: data.kyc_score ?? 0,
        reputation: meta?.reputation ?? data.reputation_score ?? 0,
        rank: meta?.rank ?? data.reputation_score ?? 0,
        name: meta?.name,
        status: STATE_LABEL[data.state ?? 0] ?? 'unknown',
        registeredAt: data.created_at,
      };
    },
  );

  app.get<{ Querystring: { page?: number; pageSize?: number; q?: string; owner?: string } }>(
    '/list',
    {
      schema: {
        description: 'Protocol-wide agent list (admin)',
        tags: ['agents'],
        querystring: Type.Object({
          page: Type.Optional(Type.Number({ minimum: 1, default: 1 })),
          pageSize: Type.Optional(Type.Number({ minimum: 1, maximum: 100, default: 25 })),
          q: Type.Optional(Type.String()),
        }),
        response: { 200: Response },
      },
    },
    async (request) => {
      const page = request.query.page ?? 1;
      const pageSize = request.query.pageSize ?? 25;
      const q = request.query.q?.trim();
      const supabase = getSupabase(app.config.SUPABASE_URL, app.config.SUPABASE_SERVICE_KEY);

      const from = (page - 1) * pageSize;
      const to = from + pageSize - 1;

      let query = supabase
        .from('agents')
        .select('fingerprint, owner_did, kyc_score, reputation_score, state, created_at, metadata', {
          count: 'exact',
        })
        .order('created_at', { ascending: false })
        .range(from, to);

      if (q) {
        query = query.or(`fingerprint.ilike.%${q}%,owner_did.ilike.%${q}%`);
      }

      const { data, count } = await query;
      const rows = (data ?? []).map((r: {
        fingerprint: string;
        owner_did: string;
        kyc_score: number | null;
        reputation_score: number | null;
        state: number | null;
        created_at: string;
        metadata: { name?: string; reputation?: number; rank?: number } | null;
      }) => ({
        did: `did:aip:${r.fingerprint}`,
        owner: r.owner_did,
        kycScore: r.kyc_score ?? 0,
        reputation: r.metadata?.reputation ?? r.reputation_score ?? 0,
        rank: r.metadata?.rank ?? r.reputation_score ?? 0,
        name: r.metadata?.name,
        status: STATE_LABEL[r.state ?? 0] ?? 'unknown',
        registeredAt: r.created_at,
      }));

      return { rows, total: count ?? 0 };
    },
  );
}
