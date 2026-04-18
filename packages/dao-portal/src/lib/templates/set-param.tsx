'use client';
import { z } from 'zod';
import { encodeFunctionData, type Address } from 'viem';
import type { ProposalTemplate } from './types';
import { Input } from '@/components/ui/input';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';

const ADDRESSES = {
  FeeCollector: process.env.NEXT_PUBLIC_FEE_COLLECTOR_ADDRESS as Address,
  AgentRank: process.env.NEXT_PUBLIC_AGENT_RANK_ADDRESS as Address,
  AgentLifecycle: process.env.NEXT_PUBLIC_AGENT_LIFECYCLE_ADDRESS as Address,
  Governor: process.env.NEXT_PUBLIC_DAO_GOVERNOR_ADDRESS as Address,
};
const FIELDS = {
  FeeCollector: { registrationFee: 'setRegistrationFee' },
  AgentRank: { maxEndorsements: 'setMaxEndorsements' },
  AgentLifecycle: { inactivityThreshold: 'setInactivityThreshold' },
  Governor: {
    votingDelay: 'setVotingDelay', votingPeriod: 'setVotingPeriod',
    proposalThreshold: 'setProposalThreshold', quorumNumerator: 'updateQuorumNumerator',
  },
} as const;

const schema = z.object({
  contract: z.enum(['FeeCollector', 'AgentRank', 'AgentLifecycle', 'Governor']),
  field: z.string(),
  newValue: z.string().regex(/^\d+$/, 'Numeric only'),
});
type Form = z.infer<typeof schema>;

export const setParamTemplate: ProposalTemplate<Form> = {
  key: 'set_param',
  label: 'Set protocol parameter',
  category: 'param',
  description: 'Change a governance-gated numeric parameter.',
  schema,
  FormComponent({ value, onChange }) {
    const c = value?.contract ?? 'FeeCollector';
    const fields = Object.keys(FIELDS[c as keyof typeof FIELDS]);
    return (
      <div className="space-y-4">
        <Select value={c} onValueChange={(v) => onChange({ ...(value ?? {} as any), contract: v as any, field: Object.keys(FIELDS[v as keyof typeof FIELDS])[0] })}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            {(Object.keys(FIELDS) as Array<keyof typeof FIELDS>).map((k) => <SelectItem key={k} value={k}>{k}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={value?.field ?? fields[0]} onValueChange={(v) => onChange({ ...(value ?? {} as any), field: v })}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>{fields.map((f) => <SelectItem key={f} value={f}>{f}</SelectItem>)}</SelectContent>
        </Select>
        <Input
          placeholder="New value (uint256)"
          value={value?.newValue ?? ''}
          onChange={(e) => onChange({ ...(value ?? {} as any), newValue: e.target.value })}
        />
      </div>
    );
  },
  encode(form) {
    const target = ADDRESSES[form.contract];
    const fnName = (FIELDS as any)[form.contract][form.field];
    const calldata = encodeFunctionData({
      abi: [{ type: 'function', name: fnName, inputs: [{ type: 'uint256' }], outputs: [] }],
      functionName: fnName, args: [BigInt(form.newValue)],
    });
    return {
      targets: [target], values: [0n], calldatas: [calldata],
      descriptionStub: `Set ${form.contract}.${form.field} = ${form.newValue}`,
    };
  },
  renderSummary(form) {
    return <div>Set <code>{form.contract}.{form.field}</code> to <strong>{form.newValue}</strong></div>;
  },
};
