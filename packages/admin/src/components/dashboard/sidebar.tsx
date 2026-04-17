'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutDashboard, Users, Settings, UserCog } from 'lucide-react';

import { cn } from '@/lib/utils';

const items = [
  { href: '/', label: 'Overview', icon: LayoutDashboard },
  { href: '/agents', label: 'Agents', icon: Users },
  { href: '/settings/invites', label: 'Invites', icon: Settings, superAdminOnly: true },
  { href: '/settings/admins', label: 'Admins', icon: UserCog, superAdminOnly: true },
] as const;

export function Sidebar({ role }: { role: 'super_admin' | 'admin' }) {
  const pathname = usePathname();
  return (
    <aside className="w-56 border-r bg-card p-4">
      <div className="mb-6 text-lg font-semibold">AIP Admin</div>
      <nav className="space-y-1">
        {items
          .filter((i) => !('superAdminOnly' in i && i.superAdminOnly) || role === 'super_admin')
          .map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className={cn(
                'flex items-center gap-2 rounded px-3 py-2 text-sm hover:bg-accent',
                pathname === href && 'bg-accent',
              )}
            >
              <Icon className="h-4 w-4" />
              {label}
            </Link>
          ))}
      </nav>
    </aside>
  );
}
