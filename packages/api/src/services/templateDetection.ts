import { toFunctionSelector, type Address, type Hex } from 'viem';

export interface KnownAddresses {
  feeCollector?: Address;
  agentRank?: Address;
  agentLifecycle?: Address;
  agentRegistry?: Address;
  governor?: Address;
}

export type TemplateKey =
  | 'unsuspend' | 'set_param' | 'grant_role' | 'revoke_role'
  | 'treasury_withdraw' | 'registry_pause_toggle' | 'generic';

const SELECTORS = {
  setRegistrationFee: toFunctionSelector('function setRegistrationFee(uint256)'),
  setTreasury: toFunctionSelector('function setTreasury(address)'),
  withdraw: toFunctionSelector('function withdraw()'),
  withdrawAmount: toFunctionSelector('function withdrawAmount(uint256)'),
  setMaxEndorsements: toFunctionSelector('function setMaxEndorsements(uint256)'),
  setInactivityThreshold: toFunctionSelector('function setInactivityThreshold(uint256)'),
  unsuspend: toFunctionSelector('function unsuspend(bytes32)'),
  pause: toFunctionSelector('function pause()'),
  unpause: toFunctionSelector('function unpause()'),
  grantRole: toFunctionSelector('function grantRole(bytes32,address)'),
  revokeRole: toFunctionSelector('function revokeRole(bytes32,address)'),
};

export function detectTemplate(args: {
  targets: Address[];
  calldatas: Hex[];
  knownAddresses: KnownAddresses;
}): { template: TemplateKey; data: unknown } {
  if (args.targets.length !== 1) return { template: 'generic', data: null };
  const target = args.targets[0].toLowerCase();
  const calldata = args.calldatas[0];
  const selector = calldata.slice(0, 10);

  const { feeCollector, agentRank, agentLifecycle, agentRegistry, governor: _governor } = args.knownAddresses;

  if (target === feeCollector?.toLowerCase()) {
    if (selector === SELECTORS.setRegistrationFee) return { template: 'set_param', data: { contract: 'FeeCollector', field: 'registrationFee' } };
    if (selector === SELECTORS.setTreasury) return { template: 'set_param', data: { contract: 'FeeCollector', field: 'treasury' } };
    if (selector === SELECTORS.withdraw || selector === SELECTORS.withdrawAmount) return { template: 'treasury_withdraw', data: null };
  }
  if (target === agentRank?.toLowerCase() && selector === SELECTORS.setMaxEndorsements) {
    return { template: 'set_param', data: { contract: 'AgentRank', field: 'maxEndorsements' } };
  }
  if (target === agentLifecycle?.toLowerCase()) {
    if (selector === SELECTORS.setInactivityThreshold) return { template: 'set_param', data: { contract: 'AgentLifecycle', field: 'inactivityThreshold' } };
    if (selector === SELECTORS.unsuspend) return { template: 'unsuspend', data: null };
  }
  if (target === agentRegistry?.toLowerCase()) {
    if (selector === SELECTORS.pause || selector === SELECTORS.unpause) return { template: 'registry_pause_toggle', data: null };
  }
  if (selector === SELECTORS.grantRole) return { template: 'grant_role', data: null };
  if (selector === SELECTORS.revokeRole) return { template: 'revoke_role', data: null };

  return { template: 'generic', data: null };
}
