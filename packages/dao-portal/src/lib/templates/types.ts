import type { z } from 'zod';
import type { Address, Hex } from 'viem';
import type { ReactNode } from 'react';

export interface EncodedProposal {
  targets: Address[];
  values: bigint[];
  calldatas: Hex[];
  descriptionStub: string;
}

export interface ProposalTemplate<Form = unknown> {
  key: string;
  label: string;
  category: 'agent' | 'param' | 'role' | 'treasury' | 'registry' | 'governor';
  description: string;
  schema: z.ZodType<Form>;
  FormComponent: React.ComponentType<{ value: Form | undefined; onChange: (v: Form) => void }>;
  encode(form: Form): EncodedProposal;
  renderSummary(form: Form): ReactNode;
}
