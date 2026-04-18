'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useWriteContract } from 'wagmi';
import { toast } from 'sonner';
import { DisputeCouncilABI } from '@aip/shared';
import { Nav } from '@/components/nav';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { AgentPicker } from '@/components/agent-picker';

const COUNCIL = process.env.NEXT_PUBLIC_DAO_COUNCIL_ADDRESS as `0x${string}`;
const TYPES = ['AgentSuspension', 'MachineBan'];

export default function NewDispute() {
  const router = useRouter();
  const { writeContractAsync, isPending } = useWriteContract();
  const [subject, setSubject] = useState<string>();
  const [type, setType] = useState(0);
  const [evidence, setEvidence] = useState('');

  const submit = async () => {
    if (!subject) return toast.error('Pick subject agent');
    if (!/^0x[a-fA-F0-9]{64}$/.test(subject)) return toast.error('Invalid subject fingerprint');
    try {
      const hash = await writeContractAsync({
        abi: DisputeCouncilABI, address: COUNCIL, functionName: 'openDispute',
        args: [subject as `0x${string}`, type],
      });
      toast.success(`Dispute opened: ${hash.slice(0, 10)}…`);
      router.push('/disputes');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Open failed');
    }
  };

  return (
    <>
      <Nav />
      <main className="mx-auto max-w-2xl px-6 py-8 space-y-6">
        <h1 className="text-3xl font-bold">Open dispute</h1>
        <Card>
          <CardHeader><CardTitle>Subject agent</CardTitle></CardHeader>
          <CardContent><AgentPicker value={subject} onChange={setSubject} /></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Dispute type</CardTitle></CardHeader>
          <CardContent>
            <Select value={String(type)} onValueChange={(v) => setType(Number(v))}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{TYPES.map((t, i) => <SelectItem key={t} value={String(i)}>{t}</SelectItem>)}</SelectContent>
            </Select>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Evidence URI (optional)</CardTitle></CardHeader>
          <CardContent>
            <Textarea placeholder="ipfs://… or https://…" value={evidence} onChange={(e) => setEvidence(e.target.value)} />
            <p className="text-xs text-muted-foreground mt-2">Evidence URI is passed via the next transaction if the contract requires it.</p>
          </CardContent>
        </Card>
        <Button onClick={submit} disabled={isPending}>Submit</Button>
      </main>
    </>
  );
}
