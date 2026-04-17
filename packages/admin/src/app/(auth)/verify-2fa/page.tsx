'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function Verify2FAPage() {
  const router = useRouter();

  const [mode, setMode] = useState<'totp' | 'backup'>('totp');
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const body = mode === 'totp' ? { token: value } : { backupCode: value };
      const res = await fetch('/api/auth/verify-2fa', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error?.message ?? 'Verification failed. Please try again.');
        return;
      }

      // D9: server has cleared pending_totp via Set-Cookie — just follow next
      router.push(data.next ?? '/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  function toggleMode() {
    setMode((m) => (m === 'totp' ? 'backup' : 'totp'));
    setValue('');
    setError(null);
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Two-factor verification</CardTitle>
          <CardDescription>
            {mode === 'totp'
              ? 'Enter the 6-digit code from your authenticator app.'
              : 'Enter one of your 8-character backup codes.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="v">{mode === 'totp' ? '6-digit code' : '8-character backup code'}</Label>
              <Input
                id="v"
                type="text"
                value={value}
                onChange={(e) =>
                  setValue(mode === 'backup' ? e.target.value.toUpperCase() : e.target.value)
                }
                placeholder={mode === 'totp' ? '000000' : 'ABCD1234'}
                pattern={mode === 'totp' ? '\\d{6}' : '[A-Z0-9]{8}'}
                maxLength={mode === 'totp' ? 6 : 8}
                inputMode={mode === 'totp' ? 'numeric' : 'text'}
                autoComplete="one-time-code"
                required
                disabled={loading}
              />
            </div>

            {error && (
              <p className="text-sm text-destructive" role="alert">
                {error}
              </p>
            )}

            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? 'Verifying…' : 'Verify'}
            </Button>
          </form>

          <button
            type="button"
            className="w-full text-sm text-muted-foreground underline"
            onClick={toggleMode}
          >
            {mode === 'totp' ? 'Use a backup code instead' : 'Use authenticator code instead'}
          </button>
        </CardContent>
      </Card>
    </div>
  );
}
