'use client';
import { z } from 'zod';
import { encodeFunctionData, type Address } from 'viem';
import type { ProposalTemplate } from './types';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';

const REGISTRY = process.env.NEXT_PUBLIC_AGENT_REGISTRY_ADDRESS as Address;
const schema = z.object({ action: z.enum(['pause', 'unpause']) });
type Form = z.infer<typeof schema>;

export const registryPauseToggleTemplate: ProposalTemplate<Form> = {
  key: 'registry_pause_toggle',
  label: 'Pause / unpause registry',
  category: 'registry',
  description: 'Halt or resume new agent registrations.',
  schema,
  FormComponent({ value, onChange }) {
    return (
      <Select value={value?.action ?? 'pause'} onValueChange={(v) => onChange({ action: v as Form['action'] })}>
        <SelectTrigger><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value="pause">Pause</SelectItem><SelectItem value="unpause">Unpause</SelectItem></SelectContent>
      </Select>
    );
  },
  encode(form) {
    const calldata = encodeFunctionData({
      abi: [{ type: 'function', name: form.action, inputs: [], outputs: [] }],
      functionName: form.action, args: [],
    });
    return { targets: [REGISTRY], values: [0n], calldatas: [calldata], descriptionStub: `${form.action} AgentRegistry` };
  },
  renderSummary(form) { return <div><strong>{form.action}</strong> AgentRegistry</div>; },
};
