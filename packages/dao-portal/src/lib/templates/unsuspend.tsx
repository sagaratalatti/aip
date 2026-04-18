'use client';
import { z } from 'zod';
import { encodeFunctionData, type Address } from 'viem';
import type { ProposalTemplate } from './types';
import { AgentPicker } from '@/components/agent-picker';
import { Textarea } from '@/components/ui/textarea';

const LIFECYCLE = process.env.NEXT_PUBLIC_AGENT_LIFECYCLE_ADDRESS as Address;

const schema = z.object({
  fingerprint: z.string().regex(/^0x[a-fA-F0-9]{64}$/, 'Must be 32-byte hex'),
  reason: z.string().min(10, 'Explain why'),
});
type Form = z.infer<typeof schema>;

export const unsuspendTemplate: ProposalTemplate<Form> = {
  key: 'unsuspend',
  label: 'Unsuspend agent',
  category: 'agent',
  description: 'Restore an agent from suspended to active state.',
  schema,
  FormComponent({ value, onChange }) {
    return (
      <div className="space-y-4">
        <AgentPicker
          value={value?.fingerprint}
          onChange={(fp) => onChange({ fingerprint: fp, reason: value?.reason ?? '' })}
          filter="suspended"
        />
        <Textarea
          placeholder="Why should this agent be unsuspended?"
          value={value?.reason ?? ''}
          onChange={(e) => onChange({ fingerprint: value?.fingerprint ?? '', reason: e.target.value })}
        />
      </div>
    );
  },
  encode(form) {
    const calldata = encodeFunctionData({
      abi: [{ type: 'function', name: 'unsuspend', inputs: [{ type: 'bytes32' }], outputs: [] }],
      functionName: 'unsuspend', args: [form.fingerprint as `0x${string}`],
    });
    return {
      targets: [LIFECYCLE], values: [0n], calldatas: [calldata],
      descriptionStub: `Unsuspend agent ${form.fingerprint}\n\n${form.reason}`,
    };
  },
  renderSummary(form) {
    return <div>Unsuspend <code>{form.fingerprint.slice(0, 12)}…</code></div>;
  },
};
