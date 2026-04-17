import { NextResponse } from 'next/server';

import { getCurrentAdmin } from '@/lib/auth/session';
import { listAgents } from '@/lib/chain/agents';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const admin = await getCurrentAdmin();
  if (!admin || !admin.totpVerifiedAt || admin.pendingTotp) {
    return NextResponse.json(
      { error: { code: 'unauthorized', message: 'not authorized' } },
      { status: 401 },
    );
  }
  const url = new URL(req.url);
  const page = Math.max(1, Number(url.searchParams.get('page') ?? '1'));
  const pageSize = Math.min(100, Math.max(1, Number(url.searchParams.get('pageSize') ?? '25')));
  const query = url.searchParams.get('q') ?? undefined;
  try {
    const result = await listAgents({ page, pageSize, query });
    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      { error: { code: 'upstream_error', message: 'agents unavailable' } },
      { status: 503 },
    );
  }
}
