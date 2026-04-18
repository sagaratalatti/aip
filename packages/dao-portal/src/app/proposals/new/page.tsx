'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAccount, useWriteContract } from 'wagmi';
import { toast } from 'sonner';
import { AIPGovernorABI } from '@aip/shared';
import { Nav } from '@/components/nav';
import { WizardSteps } from '@/components/wizard-steps';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { templates } from '@/lib/templates';
import { GOVERNOR_ADDRESS } from '@/lib/env';

const GOV = GOVERNOR_ADDRESS as `0x${string}`;

export default function NewProposal() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [tplKey, setTplKey] = useState<string>();
  const [form, setForm] = useState<any>();
  const [description, setDescription] = useState('');
  const { address } = useAccount();
  const { writeContractAsync } = useWriteContract();
  const tpl = templates.find((t) => t.key === tplKey);

  const submit = async () => {
    if (!tpl) return;
    const encoded = tpl.encode(form);
    try {
      const hash = await writeContractAsync({
        abi: AIPGovernorABI, address: GOV, functionName: 'propose',
        args: [encoded.targets, encoded.values, encoded.calldatas, `${encoded.descriptionStub}\n\n${description}`],
      });
      toast.success(`Proposal submitted: ${hash.slice(0, 10)}…`);
      router.push('/proposals');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Propose failed');
    }
  };

  const canProceed = step === 0 ? !!tplKey : step === 1 ? tpl?.schema.safeParse(form).success ?? false : step === 2 ? description.length >= 10 : true;

  return (
    <>
      <Nav />
      <main className="mx-auto max-w-2xl px-6 py-8">
        <h1 className="text-3xl font-bold mb-6">Create proposal</h1>
        {!address && <Card><CardContent className="py-6 text-center text-muted-foreground">Connect wallet to continue</CardContent></Card>}
        {address && (
          <WizardSteps
            step={step} total={4}
            onNext={() => step === 3 ? submit() : setStep(step + 1)}
            onBack={() => setStep(Math.max(0, step - 1))}
            canProceed={canProceed}
          >
            {step === 0 && (
              <div className="grid gap-3">
                {templates.map((t) => (
                  <Card
                    key={t.key}
                    className={`cursor-pointer transition ${tplKey === t.key ? 'border-primary' : ''}`}
                    onClick={() => setTplKey(t.key)}
                  >
                    <CardHeader><CardTitle>{t.label}</CardTitle></CardHeader>
                    <CardContent className="text-sm text-muted-foreground">{t.description}</CardContent>
                  </Card>
                ))}
              </div>
            )}
            {step === 1 && tpl && <tpl.FormComponent value={form} onChange={setForm} />}
            {step === 2 && (
              <Textarea
                rows={10}
                placeholder="Markdown description for this proposal…"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            )}
            {step === 3 && tpl && (
              <Card>
                <CardHeader><CardTitle>Review</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  <div>{tpl.renderSummary(form)}</div>
                  <div className="text-xs text-muted-foreground whitespace-pre-wrap font-mono border border-border rounded p-3">
                    {JSON.stringify(tpl.encode(form), (_, v) => typeof v === 'bigint' ? v.toString() : v, 2)}
                  </div>
                </CardContent>
              </Card>
            )}
          </WizardSteps>
        )}
      </main>
    </>
  );
}
