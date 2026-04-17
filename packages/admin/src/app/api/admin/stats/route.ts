import { NextResponse } from 'next/server';

import { getCurrentAdmin } from '@/lib/auth/session';
import { getProtocolStats } from '@/lib/chain/stats';

export const runtime = 'nodejs';

export async function GET() {
  const admin = await getCurrentAdmin();
  if (!admin || !admin.totpVerifiedAt || admin.pendingTotp) {
    return NextResponse.json(
      { error: { code: 'unauthorized', message: 'not authorized' } },
      { status: 401 },
    );
  }
  try {
    const stats = await getProtocolStats();
    return NextResponse.json(stats);
  } catch {
    return NextResponse.json(
      { error: { code: 'upstream_error', message: 'stats unavailable' } },
      { status: 503 },
    );
  }
}
