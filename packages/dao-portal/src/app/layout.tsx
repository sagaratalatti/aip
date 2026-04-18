// packages/dao-portal/src/app/layout.tsx
import './globals.css';
import type { Metadata } from 'next';
import { Providers } from './providers';
import { Toaster } from 'sonner';

export const metadata: Metadata = { title: 'AIP DAO', description: 'AIP governance portal' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // Dark-only by design; theme toggle is out of scope.
    <html lang="en" className="dark">
      <body className="min-h-screen bg-background text-foreground antialiased">
        <Providers>{children}</Providers>
        <Toaster position="bottom-right" richColors />
      </body>
    </html>
  );
}
