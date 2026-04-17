'use client';

import { Button } from '@/components/ui/button';

export function Topbar({ email }: { email: string }) {
  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    window.location.href = '/login';
  }

  return (
    <header className="flex items-center justify-between border-b bg-card px-6 py-3">
      <div className="text-sm text-muted-foreground">Signed in as {email}</div>
      <Button variant="outline" size="sm" onClick={logout}>
        Sign out
      </Button>
    </header>
  );
}
