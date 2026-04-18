'use client';
import { z } from 'zod';
import { encodeFunctionData, parseEther, type Address } from 'viem';
import type { ProposalTemplate } from './types';
import { Input } from '@/components/ui/input';

const FEE = process.env.NEXT_PUBLIC_FEE_COLLECTOR_ADDRESS as Address;
const schema = z.object({
  amountEth: z.string().regex(/^(all|\d+(\.\d+)?)$/),
});
type Form = z.infer<typeof schema>;

export const treasuryWithdrawTemplate: ProposalTemplate<Form> = {
  key: 'treasury_withdraw',
  label: 'Withdraw from treasury',
  category: 'treasury',
  description: 'Transfer funds out of FeeCollector to the configured treasury.',
  schema,
  FormComponent({ value, onChange }) {
    return (
      <div>
        <Input placeholder='Amount in ETH, or "all"'
          value={value?.amountEth ?? ''} onChange={(e) => onChange({ amountEth: e.target.value })} />
      </div>
    );
  },
  encode(form) {
    if (form.amountEth === 'all') {
      const calldata = encodeFunctionData({
        abi: [{ type: 'function', name: 'withdraw', inputs: [], outputs: [] }],
        functionName: 'withdraw', args: [],
      });
      return { targets: [FEE], values: [0n], calldatas: [calldata], descriptionStub: 'Withdraw all treasury funds' };
    }
    const wei = parseEther(form.amountEth);
    const calldata = encodeFunctionData({
      abi: [{ type: 'function', name: 'withdrawAmount', inputs: [{ type: 'uint256' }], outputs: [] }],
      functionName: 'withdrawAmount', args: [wei],
    });
    return { targets: [FEE], values: [0n], calldatas: [calldata], descriptionStub: `Withdraw ${form.amountEth} ETH from treasury` };
  },
  renderSummary(form) {
    return <div>Withdraw <strong>{form.amountEth}</strong> from FeeCollector</div>;
  },
};
