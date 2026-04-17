'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';

type InviteRole = 'super_admin' | 'admin';

type Row = {
  code: string;
  role: InviteRole;
  created_at: string;
  expires_at: string;
  redeemed_at: string | null;
};

export default function InvitesPage() {
  const qc = useQueryClient();
  const [role, setRole] = useState<InviteRole>('admin');
  const [lastCode, setLastCode] = useState<string | null>(null);

  const { data, isLoading, isError } = useQuery<{ rows: Row[] }>({
    queryKey: ['invites'],
    queryFn: async () => {
      const res = await fetch('/api/admin/invites');
      if (!res.ok) throw new Error('failed');
      return res.json();
    },
  });

  const create = useMutation({
    mutationFn: async () => {
      const res = await fetch('/api/admin/invites', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ role }),
      });
      if (!res.ok) throw new Error('failed');
      return res.json() as Promise<{ code: string; role: InviteRole; expiresAt: string }>;
    },
    onSuccess: (body) => {
      setLastCode(body.code);
      qc.invalidateQueries({ queryKey: ['invites'] });
    },
  });

  const inviteUrl = (c: string) => `${window.location.origin}/invite?code=${c}`;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Generate invite</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-end gap-2">
            <div className="space-y-1">
              <Label htmlFor="invite-role">Role</Label>
              <select
                id="invite-role"
                value={role}
                onChange={(e) => setRole(e.target.value as InviteRole)}
                className="rounded border bg-background px-2 py-1"
              >
                <option value="admin">admin</option>
                <option value="super_admin">super_admin</option>
              </select>
            </div>
            <Button onClick={() => create.mutate()} disabled={create.isPending}>
              Generate
            </Button>
          </div>
          {create.isError && (
            <p className="text-sm text-destructive">Failed to create invite.</p>
          )}
          {lastCode && (
            <div className="rounded bg-muted p-3 text-sm">
              <div>New invite link:</div>
              <code className="break-all">{inviteUrl(lastCode)}</code>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>All invites</CardTitle>
        </CardHeader>
        <CardContent>
          {isError && (
            <p className="mb-4 text-sm text-destructive">
              Invite list is temporarily unavailable.
            </p>
          )}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Code</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Created</TableHead>
                <TableHead>Expires</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && (
                <TableRow>
                  <TableCell colSpan={5}>Loading…</TableCell>
                </TableRow>
              )}
              {!isLoading &&
                (data?.rows ?? []).map((r) => (
                  <TableRow key={r.code}>
                    <TableCell className="font-mono text-xs">{r.code}</TableCell>
                    <TableCell>
                      <Badge>{r.role}</Badge>
                    </TableCell>
                    <TableCell>{new Date(r.created_at).toLocaleDateString()}</TableCell>
                    <TableCell>{new Date(r.expires_at).toLocaleDateString()}</TableCell>
                    <TableCell>
                      {r.redeemed_at ? (
                        <Badge variant="secondary">redeemed</Badge>
                      ) : new Date(r.expires_at) < new Date() ? (
                        <Badge variant="destructive">expired</Badge>
                      ) : (
                        <Badge>active</Badge>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              {!isLoading && (data?.rows ?? []).length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground">
                    No invites yet
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
