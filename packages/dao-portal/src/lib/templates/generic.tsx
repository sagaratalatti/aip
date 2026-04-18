'use client';
import { z } from 'zod';
import type { Hex, Address } from 'viem';
import type { ProposalTemplate } from './types';
import { Input } from '@/components/ui/input';

const schema = z.object({
  target: z.string().regex(/^0x[a-fA-F0-9]{40}$/),
  value: z.string().regex(/^\d+$/),
  calldata: z.string().regex(/^0x[a-fA-F0-9]*$/),
});
type Form = z.infer<typeof schema>;

export const genericTemplate: ProposalTemplate<Form> = {
  key: 'generic',
  label: 'Raw calldata',
  category: 'governor',
  description: 'Escape hatch for proposals no template covers.',
  schema,
  FormComponent({ value, onChange }) {
    const v = value ?? { target: '', value: '0', calldata: '0x' };
    return (
      <div className="space-y-3">
        <Input placeholder="Target (0x…)" value={v.target} onChange={(e) => onChange({ ...v, target: e.target.value })} />
        <Input placeholder="Value (wei)" value={v.value} onChange={(e) => onChange({ ...v, value: e.target.value })} />
        <Input placeholder="Calldata (0x…)" value={v.calldata} onChange={(e) => onChange({ ...v, calldata: e.target.value })} />
      </div>
    );
  },
  encode(form) {
    return {
      targets: [form.target as Address], values: [BigInt(form.value)], calldatas: [form.calldata as Hex],
      descriptionStub: `Call ${form.target.slice(0, 10)}… with ${form.calldata.slice(0, 18)}…`,
    };
  },
  renderSummary(form) { return <div>Raw call to <code>{form.target.slice(0, 10)}…</code></div>; },
};
