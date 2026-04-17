import { redirect } from 'next/navigation';

import { Sidebar } from '@/components/dashboard/sidebar';
import { Topbar } from '@/components/dashboard/topbar';
import { getCurrentAdmin } from '@/lib/auth/session';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const admin = await getCurrentAdmin();
  if (!admin) redirect('/login');
  if (!admin.totpVerifiedAt) redirect('/setup-2fa');
  if (admin.pendingTotp) redirect('/verify-2fa');

  return (
    <div className="flex min-h-screen">
      <Sidebar role={admin.role} />
      <div className="flex-1">
        <Topbar email={admin.email} />
        <main className="p-6">{children}</main>
      </div>
    </div>
  );
}
