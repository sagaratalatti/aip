// packages/dao-portal/src/components/nav.tsx
'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion } from 'framer-motion';
import { WalletConnect } from './wallet-connect';
import { fadeInUp } from '@/lib/animations';

const links = [
  { href: '/proposals', label: 'Proposals' },
  { href: '/disputes', label: 'Disputes' },
  { href: '/council', label: 'Council' },
  { href: '/treasury', label: 'Treasury' },
  { href: '/delegate', label: 'Delegate' },
];

export function Nav() {
  const pathname = usePathname() ?? '';
  return (
    <motion.nav
      variants={fadeInUp} initial="hidden" animate="visible"
      className="flex items-center justify-between border-b border-border px-6 py-3"
    >
      <Link href="/" className="text-lg font-semibold tracking-tight">AIP DAO</Link>
      <div className="flex items-center gap-6">
        {links.map((l) => {
          const isActive = pathname === l.href || pathname.startsWith(l.href + '/');
          return (
            <Link
              key={l.href}
              href={l.href}
              aria-current={isActive ? 'page' : undefined}
              className={`text-sm transition-colors ${isActive ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
            >
              {l.label}
            </Link>
          );
        })}
        <WalletConnect />
      </div>
    </motion.nav>
  );
}
