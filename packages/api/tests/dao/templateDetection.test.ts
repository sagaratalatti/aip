import { describe, it, expect } from 'vitest';
import { detectTemplate } from '../../src/services/templateDetection.js';
import { encodeFunctionData } from 'viem';

const FEE_COLLECTOR = '0xFfffFFfFfFfFffFfFfffffFFFFffffFfFFffFf01' as const;

describe('detectTemplate', () => {
  it('detects setRegistrationFee as set_param', () => {
    const calldata = encodeFunctionData({
      abi: [{ type: 'function', name: 'setRegistrationFee', inputs: [{ type: 'uint256' }], outputs: [] }],
      functionName: 'setRegistrationFee',
      args: [1000n],
    });
    const result = detectTemplate({
      targets: [FEE_COLLECTOR],
      calldatas: [calldata],
      knownAddresses: { feeCollector: FEE_COLLECTOR } as any,
    });
    expect(result.template).toBe('set_param');
    expect(result.data).toMatchObject({ contract: 'FeeCollector', field: 'registrationFee' });
  });
});
