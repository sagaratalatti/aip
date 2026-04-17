'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import QRCode from 'qrcode';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

type Step = 'loading' | 'scan' | 'verify' | 'backup' | 'error';

export default function Setup2FAPage() {
  const router = useRouter();

  const [step, setStep] = useState<Step>('loading');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [secret, setSecret] = useState<string>('');
  const [token, setToken] = useState<string>('');
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [savedCodes, setSavedCodes] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  // On mount: GET the secret + build QR
  useEffect(() => {
    async function fetchSecret() {
      try {
        const res = await fetch('/api/auth/verify-2fa-setup');
        const json = await res.json();
        if (!res.ok) {
          setErrorMsg(json.error?.message ?? 'Failed to load 2FA setup');
          setStep('error');
          return;
        }
        const url = await QRCode.toDataURL(json.otpauthUri);
        setQrDataUrl(url);
        setSecret(json.secret);
        setStep('scan');
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Network error');
        setStep('error');
      }
    }
    fetchSecret();
  }, []);

  async function handleVerify(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg('');

    try {
      const res = await fetch('/api/auth/verify-2fa-setup', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      const json = await res.json();

      if (!res.ok) {
        setErrorMsg(json.error?.message ?? 'Verification failed');
        return;
      }

      setBackupCodes(json.backupCodes);
      setStep('backup');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Network error');
    } finally {
      setSubmitting(false);
    }
  }

  if (step === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <p className="text-sm text-muted-foreground">Loading 2FA setup…</p>
      </div>
    );
  }

  if (step === 'error') {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle>Setup Failed</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-destructive" role="alert">
              {errorMsg}
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (step === 'backup') {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle>Save Your Backup Codes</CardTitle>
            <CardDescription>
              Store these codes somewhere safe. They will not be shown again. Each code can only be
              used once.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <ul className="rounded-md border bg-muted p-4 space-y-1">
              {backupCodes.map((code) => (
                <li key={code} className="font-mono text-sm">
                  {code}
                </li>
              ))}
            </ul>

            <div className="flex items-center gap-2">
              <input
                id="saved-codes"
                type="checkbox"
                checked={savedCodes}
                onChange={(e) => setSavedCodes(e.target.checked)}
                className="h-4 w-4"
              />
              <Label htmlFor="saved-codes">I have saved these codes</Label>
            </div>

            <Button
              className="w-full"
              disabled={!savedCodes}
              onClick={() => router.push('/')}
            >
              Continue to Dashboard
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // step === 'scan' (default)
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Set Up Two-Factor Authentication</CardTitle>
          <CardDescription>
            Scan the QR code with your authenticator app, then enter the 6-digit code to confirm.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* QR code — plain <img> is fine for a same-origin data URL */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={qrDataUrl}
            alt="TOTP QR code"
            className="mx-auto block h-48 w-48"
          />

          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">
              Can&apos;t scan? Enter this secret manually:
            </p>
            <p className="font-mono text-sm break-all select-all">{secret}</p>
          </div>

          <form onSubmit={handleVerify} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="token">Verification Code</Label>
              <Input
                id="token"
                type="text"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                value={token}
                onChange={(e) => setToken(e.target.value.replace(/\D/g, ''))}
                placeholder="000000"
                required
                disabled={submitting}
                autoComplete="one-time-code"
              />
            </div>

            {errorMsg && (
              <p className="text-sm text-destructive" role="alert">
                {errorMsg}
              </p>
            )}

            <Button type="submit" className="w-full" disabled={submitting || token.length !== 6}>
              {submitting ? 'Verifying…' : 'Verify & Enable 2FA'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
