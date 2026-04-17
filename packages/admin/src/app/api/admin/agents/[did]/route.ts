import { NextResponse } from 'next/server';

import { getCurrentAdmin } from '@/lib/auth/session';
import { getAgentByDid } from '@/lib/chain/agents';

export const runtime = 'nodejs';

export async function GET(
  _req: Request,
  { params }: { params: { did: string } },
) {
  const admin = await getCurrentAdmin();
  if (!admin || !admin.totpVerifiedAt || admin.pendingTotp) {
    return NextResponse.json(
      { error: { code: 'unauthorized', message: 'not authorized' } },
      { status: 401 },
    );
  }
  try {
    // Next.js App Router already URL-decodes dynamic segments for us. Do NOT
    // double-decode — DIDs that contain '%' would be corrupted.
    const agent = await getAgentByDid(params.did);
    if (!agent) {
      return NextResponse.json(
        { error: { code: 'not_found', message: 'no such agent' } },
        { status: 404 },
      );
    }
    return NextResponse.json(agent);
  } catch {
    return NextResponse.json(
      { error: { code: 'upstream_error', message: 'agent lookup failed' } },
      { status: 503 },
    );
  }
}
