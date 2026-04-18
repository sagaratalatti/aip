import { unsuspendTemplate } from './unsuspend';
import { setParamTemplate } from './set-param';
import { grantRoleTemplate } from './grant-role';
import { treasuryWithdrawTemplate } from './treasury-withdraw';
import { registryPauseToggleTemplate } from './registry-pause-toggle';
import { genericTemplate } from './generic';

export const templates = [
  unsuspendTemplate, setParamTemplate, grantRoleTemplate,
  treasuryWithdrawTemplate, registryPauseToggleTemplate, genericTemplate,
] as const;
export type { ProposalTemplate, EncodedProposal } from './types';
