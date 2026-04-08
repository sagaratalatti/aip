import type { ChatCompletionTool } from 'openai/resources/chat/completions';

export { aipRegisterFunction } from './register.js';
export { aipIdentityFunction } from './identity.js';
export { aipReputationFunction } from './reputation.js';
export { aipAuthenticateFunction } from './authenticate.js';
export { aipTrustPathFunction } from './trustPath.js';
export { aipGraphFunction } from './graph.js';
export { aipSignFunction } from './sign.js';
export { aipSendTxFunction } from './sendTx.js';
export { aipLifecycleFunction } from './lifecycle.js';
export { aipInteractFunction } from './interact.js';

import { aipRegisterFunction } from './register.js';
import { aipIdentityFunction } from './identity.js';
import { aipReputationFunction } from './reputation.js';
import { aipAuthenticateFunction } from './authenticate.js';
import { aipTrustPathFunction } from './trustPath.js';
import { aipGraphFunction } from './graph.js';
import { aipSignFunction } from './sign.js';
import { aipSendTxFunction } from './sendTx.js';
import { aipLifecycleFunction } from './lifecycle.js';
import { aipInteractFunction } from './interact.js';

export const allFunctions: ChatCompletionTool[] = [
  aipRegisterFunction,
  aipIdentityFunction,
  aipReputationFunction,
  aipAuthenticateFunction,
  aipTrustPathFunction,
  aipGraphFunction,
  aipSignFunction,
  aipSendTxFunction,
  aipLifecycleFunction,
  aipInteractFunction,
];
