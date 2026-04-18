'use client';
import { z } from 'zod';
import { encodeFunctionData, keccak256, toBytes, type Address } from 'viem';
import type { ProposalTemplate } from './types';
import { Input } from '@/components/ui/input';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';

const ROLES = ['GUARDIAN_ROLE', 'ORACLE_ROLE', 'KEEPER_ROLE', 'REGISTRAR_ROLE'] as const;
const CONTRACTS = {
  AgentLifecycle: process.env.NEXT_PUBLIC_AGENT_LIFECYCLE_ADDRESS as Address,
  AgentRank: process.env.NEXT_PUBLIC_AGENT_RANK_ADDRESS as Address,
  AgentRegistry: process.env.NEXT_PUBLIC_AGENT_REGISTRY_ADDRESS as Address,
  AgentReputation: process.env.NEXT_PUBLIC_AGENT_REPUTATION_ADDRESS as Address,
};
const schema = z.object({
  action: z.enum(['grant', 'revoke']),
  role: z.enum(ROLES),
  contract: z.enum(['AgentLifecycle', 'AgentRank', 'AgentRegistry', 'AgentReputation']),
  target: z.string().regex(/^0x[a-fA-F0-9]{40}$/),
});
type Form = z.infer<typeof schema>;

export const grantRoleTemplate: ProposalTemplate<Form> = {
  key: 'grant_role',
  label: 'Grant / revoke role',
  category: 'role',
  description: 'Add or remove an address from a protocol role.',
  schema,
  FormComponent({ value, onChange }) {
    const v = value ?? { action: 'grant', role: 'GUARDIAN_ROLE', contract: 'AgentLifecycle', target: '' } as Form;
    return (
      <div className="space-y-4">
        <Select value={v.action} onValueChange={(x) => onChange({ ...v, action: x as Form['action'] })}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="grant">Grant</SelectItem><SelectItem value="revoke">Revoke</SelectItem></SelectContent>
        </Select>
        <Select value={v.role} onValueChange={(x) => onChange({ ...v, role: x as Form['role'] })}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>{ROLES.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={v.contract} onValueChange={(x) => onChange({ ...v, contract: x as Form['contract'] })}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>{(Object.keys(CONTRACTS) as Form['contract'][]).map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
        </Select>
        <Input placeholder="0x… target address" value={v.target} onChange={(e) => onChange({ ...v, target: e.target.value })} />
      </div>
    );
  },
  encode(form) {
    const target = CONTRACTS[form.contract];
    const roleHash = keccak256(toBytes(form.role));
    const fnName = form.action === 'grant' ? 'grantRole' : 'revokeRole';
    const calldata = encodeFunctionData({
      abi: [{ type: 'function', name: fnName, inputs: [{ type: 'bytes32' }, { type: 'address' }], outputs: [] }],
      functionName: fnName, args: [roleHash, form.target as Address],
    });
    return {
      targets: [target], values: [0n], calldatas: [calldata],
      descriptionStub: `${form.action} ${form.role} to ${form.target} on ${form.contract}`,
    };
  },
  renderSummary(form) {
    return <div>{form.action === 'grant' ? 'Grant' : 'Revoke'} <code>{form.role}</code> on <code>{form.contract}</code> for <code>{form.target.slice(0, 10)}…</code></div>;
  },
};
