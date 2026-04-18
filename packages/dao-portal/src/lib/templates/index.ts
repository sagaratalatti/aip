import { unsuspendTemplate } from './unsuspend';
import { setParamTemplate } from './set-param';
// Grant/revoke, treasury, pause, generic added in Task 16.
export const templates = [unsuspendTemplate, setParamTemplate] as const;
export type { ProposalTemplate, EncodedProposal } from './types';
