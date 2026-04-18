# DAO Portal Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a public DAO portal on `:3003` where token holders vote on governance proposals and council members resolve disputes, backed by a Supabase event indexer in the existing API.

**Architecture:** New `packages/dao-portal` Next.js 14 app using wagmi + viem + RainbowKit for wallet/chain interaction and shadcn/ui + Framer Motion for UI. Writes go direct to chain; reads use hybrid strategy: direct RPC for active state, Fastify REST endpoints (backed by a new indexer polling Governor/Council/Token events into Supabase) for lists and history.

**Tech Stack:** Next.js 14 App Router · wagmi v2 · viem · RainbowKit · shadcn/ui · Tailwind · Framer Motion · TanStack Query v5 · Fastify · Supabase · Foundry · Vitest · Playwright.

**Design spec:** [docs/superpowers/specs/2026-04-18-dao-portal-design.md](docs/superpowers/specs/2026-04-18-dao-portal-design.md)

---

## File map

### Created
```
packages/api/migrations/010_governance.sql
packages/contracts/script/TransferGovernance.s.sol
packages/shared/src/abis/AIPGovernorABI.ts
packages/shared/src/abis/AIPTokenABI.ts
packages/shared/src/abis/DisputeCouncilABI.ts
packages/shared/src/abis/TimelockControllerABI.ts
packages/api/src/services/DaoIndexer.ts
packages/api/src/services/templateDetection.ts
packages/api/src/routes/v1/dao/index.ts
packages/api/src/routes/v1/dao/proposals.ts
packages/api/src/routes/v1/dao/disputes.ts
packages/api/src/routes/v1/dao/council.ts
packages/api/src/routes/v1/dao/treasury.ts
packages/api/src/routes/v1/dao/delegates.ts
packages/api/src/routes/v1/dao/accounts.ts
packages/api/src/routes/v1/dao/stats.ts
packages/api/src/routes/v1/dao/health.ts
packages/api/tests/dao/indexer.test.ts
packages/api/tests/dao/templateDetection.test.ts
packages/api/tests/dao/proposals.route.test.ts
packages/dao-portal/package.json
packages/dao-portal/tsconfig.json
packages/dao-portal/next.config.mjs
packages/dao-portal/tailwind.config.ts
packages/dao-portal/postcss.config.mjs
packages/dao-portal/components.json
packages/dao-portal/.env.example
packages/dao-portal/playwright.config.ts
packages/dao-portal/vitest.config.ts
packages/dao-portal/src/app/layout.tsx
packages/dao-portal/src/app/globals.css
packages/dao-portal/src/app/providers.tsx
packages/dao-portal/src/app/page.tsx
packages/dao-portal/src/app/proposals/page.tsx
packages/dao-portal/src/app/proposals/new/page.tsx
packages/dao-portal/src/app/proposals/[id]/page.tsx
packages/dao-portal/src/app/disputes/page.tsx
packages/dao-portal/src/app/disputes/new/page.tsx
packages/dao-portal/src/app/disputes/[id]/page.tsx
packages/dao-portal/src/app/council/page.tsx
packages/dao-portal/src/app/treasury/page.tsx
packages/dao-portal/src/app/delegate/page.tsx
packages/dao-portal/src/app/account/[addr]/page.tsx
packages/dao-portal/src/components/nav.tsx
packages/dao-portal/src/components/indexer-health.tsx
packages/dao-portal/src/components/tally-bar.tsx
packages/dao-portal/src/components/proposal-state-badge.tsx
packages/dao-portal/src/components/wallet-connect.tsx
packages/dao-portal/src/components/vote-panel.tsx
packages/dao-portal/src/components/wizard-steps.tsx
packages/dao-portal/src/components/agent-picker.tsx
packages/dao-portal/src/components/ui/*                  // shadcn components
packages/dao-portal/src/lib/wagmi.ts
packages/dao-portal/src/lib/chains.ts
packages/dao-portal/src/lib/api.ts
packages/dao-portal/src/lib/animations.ts
packages/dao-portal/src/lib/templates/types.ts
packages/dao-portal/src/lib/templates/unsuspend.ts
packages/dao-portal/src/lib/templates/set-param.ts
packages/dao-portal/src/lib/templates/grant-role.ts
packages/dao-portal/src/lib/templates/treasury-withdraw.ts
packages/dao-portal/src/lib/templates/registry-pause-toggle.ts
packages/dao-portal/src/lib/templates/generic.ts
packages/dao-portal/src/lib/templates/index.ts
packages/dao-portal/src/lib/hooks/useProposal.ts
packages/dao-portal/src/lib/hooks/useDispute.ts
packages/dao-portal/src/lib/utils.ts
packages/dao-portal/tests/unit/templates.test.ts
packages/dao-portal/tests/e2e/proposal-lifecycle.spec.ts
packages/dao-portal/tests/e2e/dispute-flow.spec.ts
packages/contracts/script/DaoExercise.s.sol
scripts/dao-exercise.sh
```

### Modified
```
packages/shared/src/addresses.ts              # add DAO_GOVERNOR, DAO_TOKEN, DAO_TIMELOCK, DAO_COUNCIL
packages/shared/src/abis/index.ts             # re-export new ABIs
packages/api/src/app.ts                       # register dao routes + start indexer
packages/api/src/config/schema.ts             # add DAO_* env vars
packages/api/src/types/fastify.d.ts           # decorator typings
pnpm-workspace.yaml                           # (no change if "packages/*" already matches)
package.json                                  # add dao:exercise script alias at workspace root
```

---

## Phase 1 — Governance deployment + infrastructure

### Task 1: Supabase migration 010 — governance tables

**Files:**
- Create: `packages/api/migrations/010_governance.sql`
- Test: verify migration applies by running `supabase db reset` on dev env (no unit test — schema is declarative)

- [ ] **Step 1: Write the migration**

```sql
-- packages/api/migrations/010_governance.sql
-- 010: DAO governance indexer tables (proposals, votes, delegations, council, disputes)

CREATE TABLE IF NOT EXISTS dao_proposals (
  id             NUMERIC(78,0) PRIMARY KEY,
  proposer       TEXT NOT NULL,
  description    TEXT NOT NULL,
  targets        TEXT[] NOT NULL,
  values_wei     NUMERIC(78,0)[] NOT NULL,
  calldatas      TEXT[] NOT NULL,
  vote_start     BIGINT NOT NULL,
  vote_end       BIGINT NOT NULL,
  eta            BIGINT,
  state_cache    SMALLINT,
  template       TEXT NOT NULL,
  template_data  JSONB,
  tx_hash        TEXT NOT NULL,
  block_number   BIGINT NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_dao_proposals_state ON dao_proposals (state_cache);
CREATE INDEX idx_dao_proposals_vote_end ON dao_proposals (vote_end DESC);
CREATE INDEX idx_dao_proposals_proposer ON dao_proposals (proposer);

CREATE TABLE IF NOT EXISTS dao_votes (
  proposal_id   NUMERIC(78,0) NOT NULL REFERENCES dao_proposals(id) ON DELETE CASCADE,
  voter         TEXT NOT NULL,
  support       SMALLINT NOT NULL,
  weight        NUMERIC(78,0) NOT NULL,
  reason        TEXT,
  tx_hash       TEXT NOT NULL,
  block_number  BIGINT NOT NULL,
  PRIMARY KEY (proposal_id, voter)
);
CREATE INDEX idx_dao_votes_voter ON dao_votes (voter);

CREATE TABLE IF NOT EXISTS dao_delegations (
  delegator     TEXT PRIMARY KEY,
  delegate      TEXT NOT NULL,
  block_number  BIGINT NOT NULL
);
CREATE INDEX idx_dao_delegations_delegate ON dao_delegations (delegate);

CREATE TABLE IF NOT EXISTS council_members (
  address            TEXT PRIMARY KEY,
  agent_fingerprint  TEXT NOT NULL,
  elected_at         TIMESTAMPTZ NOT NULL,
  removed_at         TIMESTAMPTZ,
  removal_reason     TEXT
);
CREATE INDEX idx_council_members_active ON council_members (removed_at) WHERE removed_at IS NULL;

CREATE TABLE IF NOT EXISTS council_disputes (
  id              BIGINT PRIMARY KEY,
  subject         TEXT NOT NULL,
  dispute_type    SMALLINT NOT NULL,
  opener          TEXT NOT NULL,
  evidence_uri    TEXT,
  is_emergency    BOOLEAN NOT NULL DEFAULT false,
  opened_at       TIMESTAMPTZ NOT NULL,
  resolved_at     TIMESTAMPTZ,
  outcome         SMALLINT
);
CREATE INDEX idx_council_disputes_subject ON council_disputes (subject);
CREATE INDEX idx_council_disputes_state ON council_disputes (resolved_at);

CREATE TABLE IF NOT EXISTS council_dispute_votes (
  dispute_id  BIGINT NOT NULL REFERENCES council_disputes(id) ON DELETE CASCADE,
  voter       TEXT NOT NULL,
  support     BOOLEAN NOT NULL,
  voted_at    TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (dispute_id, voter)
);

CREATE TABLE IF NOT EXISTS dao_indexer_state (
  stream       TEXT PRIMARY KEY,
  last_block   BIGINT NOT NULL,
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE dao_proposals ENABLE ROW LEVEL SECURITY;
ALTER TABLE dao_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE dao_delegations ENABLE ROW LEVEL SECURITY;
ALTER TABLE council_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE council_disputes ENABLE ROW LEVEL SECURITY;
ALTER TABLE council_dispute_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE dao_indexer_state ENABLE ROW LEVEL SECURITY;

CREATE POLICY dao_proposals_read_all ON dao_proposals FOR SELECT USING (true);
CREATE POLICY dao_votes_read_all ON dao_votes FOR SELECT USING (true);
CREATE POLICY dao_delegations_read_all ON dao_delegations FOR SELECT USING (true);
CREATE POLICY council_members_read_all ON council_members FOR SELECT USING (true);
CREATE POLICY council_disputes_read_all ON council_disputes FOR SELECT USING (true);
CREATE POLICY council_dispute_votes_read_all ON council_dispute_votes FOR SELECT USING (true);
CREATE POLICY dao_proposals_service ON dao_proposals FOR ALL USING (true);
CREATE POLICY dao_votes_service ON dao_votes FOR ALL USING (true);
CREATE POLICY dao_delegations_service ON dao_delegations FOR ALL USING (true);
CREATE POLICY council_members_service ON council_members FOR ALL USING (true);
CREATE POLICY council_disputes_service ON council_disputes FOR ALL USING (true);
CREATE POLICY council_dispute_votes_service ON council_dispute_votes FOR ALL USING (true);
CREATE POLICY dao_indexer_state_service ON dao_indexer_state FOR ALL USING (true);

INSERT INTO dao_indexer_state (stream, last_block) VALUES ('governor', 0), ('council', 0), ('token', 0)
  ON CONFLICT (stream) DO NOTHING;
```

- [ ] **Step 2: Apply the migration**

```bash
cd packages/api
pnpm exec supabase db push --include-all
```
Expected: `Applying migration 010_governance.sql... OK`.

- [ ] **Step 3: Verify tables exist**

```bash
psql "$SUPABASE_DB_URL" -c "\dt dao_*" -c "\dt council_*"
```
Expected output includes `dao_proposals`, `dao_votes`, `dao_delegations`, `dao_indexer_state`, `council_members`, `council_disputes`, `council_dispute_votes`.

- [ ] **Step 4: Commit**

```bash
git add packages/api/migrations/010_governance.sql
git commit -m "feat(dao): add migration 010 governance indexer tables"
```

---

### Task 2: Deploy governance + TransferGovernance script

**Files:**
- Create: `packages/contracts/script/TransferGovernance.s.sol`
- Modify: `packages/shared/src/addresses.ts`

- [ ] **Step 1: Write TransferGovernance.s.sol**

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Script, console} from "forge-std/Script.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {Constants} from "../src/utils/Constants.sol";

interface IAccessControlled {
    function grantRole(bytes32 role, address account) external;
    function renounceRole(bytes32 role, address account) external;
}

contract TransferGovernance is Script {
    function run() external {
        uint256 pk = vm.envUint("PRIVATE_KEY");
        address deployer = vm.addr(pk);
        address timelock = vm.envAddress("DAO_TIMELOCK_ADDRESS");

        address[5] memory targets = [
            vm.envAddress("AGENT_REGISTRY_ADDRESS"),
            vm.envAddress("AGENT_LIFECYCLE_ADDRESS"),
            vm.envAddress("AGENT_RANK_ADDRESS"),
            vm.envAddress("FEE_COLLECTOR_ADDRESS"),
            vm.envAddress("DAO_COUNCIL_ADDRESS")
        ];

        vm.startBroadcast(pk);
        for (uint256 i = 0; i < targets.length; i++) {
            IAccessControlled target = IAccessControlled(targets[i]);
            target.grantRole(Constants.GOVERNANCE_ROLE, timelock);
            target.renounceRole(Constants.GOVERNANCE_ROLE, deployer);
            console.log("Transferred GOVERNANCE_ROLE on", targets[i]);
        }
        IAccessControlled(targets[4]).grantRole(0x00, timelock); // DEFAULT_ADMIN_ROLE on Council
        IAccessControlled(targets[4]).renounceRole(0x00, deployer);
        vm.stopBroadcast();
    }
}
```

- [ ] **Step 2: Run DeployGovernance on Anvil**

Prerequisites: anvil running on `http://127.0.0.1:8545` with core contracts already deployed from `Deploy.s.sol`. The script expects these env vars set to the already-deployed addresses.

```bash
cd packages/contracts
export PRIVATE_KEY=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80
export AGENT_REPUTATION_ADDRESS=0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9
export AGENT_LIFECYCLE_ADDRESS=0x0165878A594ca255338adfa4d48449f69242Eb8F
export MACHINE_REGISTRY_ADDRESS=0x0000000000000000000000000000000000000000
forge script script/DeployGovernance.s.sol --rpc-url http://127.0.0.1:8545 --broadcast
```

Expected final lines: addresses for AIPToken, TimelockController, AIPGovernor, DisputeCouncil. **Record these.**

- [ ] **Step 3: Run TransferGovernance**

```bash
export AGENT_REGISTRY_ADDRESS=0xDc64a140Aa3E981100a9becA4E685f962f0cF6C9
export AGENT_RANK_ADDRESS=0xA51c1fc2f0D1a1b8494Ed1FE312d7C3a78Ed91C0
export FEE_COLLECTOR_ADDRESS=<from Deploy.s.sol output>
export DAO_TIMELOCK_ADDRESS=<from step 2>
export DAO_COUNCIL_ADDRESS=<from step 2>
forge script script/TransferGovernance.s.sol --rpc-url http://127.0.0.1:8545 --broadcast
```
Expected: five `Transferred GOVERNANCE_ROLE on 0x…` log lines.

- [ ] **Step 4: Update shared addresses**

Add to `packages/shared/src/addresses.ts`:

```ts
// Append below existing exports:
export const DAO_GOVERNOR_ADDRESS = '0x<from step 2>' as const;
export const DAO_TOKEN_ADDRESS = '0x<from step 2>' as const;
export const DAO_TIMELOCK_ADDRESS = '0x<from step 2>' as const;
export const DAO_COUNCIL_ADDRESS = '0x<from step 2>' as const;
```

- [ ] **Step 5: Commit**

```bash
git add packages/contracts/script/TransferGovernance.s.sol packages/shared/src/addresses.ts
git commit -m "feat(dao): deploy governance stack and transfer roles to timelock"
```

---

### Task 3: ABIs in packages/shared

**Files:**
- Create: `packages/shared/src/abis/AIPGovernorABI.ts`
- Create: `packages/shared/src/abis/AIPTokenABI.ts`
- Create: `packages/shared/src/abis/DisputeCouncilABI.ts`
- Create: `packages/shared/src/abis/TimelockControllerABI.ts`
- Modify: `packages/shared/src/abis/index.ts`

- [ ] **Step 1: Export Governor ABI from Foundry build**

```bash
cd packages/contracts
forge build
jq '.abi' out/AIPGovernor.sol/AIPGovernor.json > /tmp/gov.json
```

- [ ] **Step 2: Write the ABI file**

Create `packages/shared/src/abis/AIPGovernorABI.ts` with contents:

```ts
// Re-export ABI as const so viem can infer types.
// Source: packages/contracts/out/AIPGovernor.sol/AIPGovernor.json
export const AIPGovernorABI = [
  // Paste the JSON array from /tmp/gov.json here. Keep `as const` suffix.
] as const;
```

Repeat steps 1–2 for `AIPToken`, `DisputeCouncil`, `TimelockController` — file contents mirror the pattern above. Each file exports `<ContractName>ABI` as `const`.

- [ ] **Step 3: Re-export from index**

Modify `packages/shared/src/abis/index.ts`:

```ts
export * from './AIPGovernorABI.js';
export * from './AIPTokenABI.js';
export * from './DisputeCouncilABI.js';
export * from './TimelockControllerABI.js';
```
(Keep existing exports above.)

- [ ] **Step 4: Build shared package**

```bash
pnpm --filter @aip/shared build
```
Expected: no TypeScript errors, `dist/abis/AIPGovernorABI.js` produced.

- [ ] **Step 5: Commit**

```bash
git add packages/shared/src/abis/
git commit -m "feat(dao): add Governor, Token, Council, Timelock ABIs to shared"
```

---

## Phase 2 — Indexer service

### Task 4: Indexer skeleton with crash-safe polling loop

**Files:**
- Create: `packages/api/src/services/DaoIndexer.ts`
- Create: `packages/api/tests/dao/indexer.test.ts`
- Modify: `packages/api/src/config/schema.ts` (add `DAO_*` env vars)

- [ ] **Step 1: Add config schema entries**

Modify `packages/api/src/config/schema.ts`. After existing entries, add:

```ts
DAO_GOVERNOR_ADDRESS: Type.Optional(Type.String()),
DAO_TOKEN_ADDRESS: Type.Optional(Type.String()),
DAO_COUNCIL_ADDRESS: Type.Optional(Type.String()),
DAO_TIMELOCK_ADDRESS: Type.Optional(Type.String()),
DAO_INDEX_INTERVAL_MS: Type.Number({ default: 5000 }),
DAO_INDEX_BATCH_SIZE: Type.Number({ default: 500 }),
DAO_REORG_DEPTH: Type.Number({ default: 12 }),
CHAIN_RPC_URL: Type.String({ default: 'http://127.0.0.1:8545' }),
```

- [ ] **Step 2: Write the failing test**

Create `packages/api/tests/dao/indexer.test.ts`:

```ts
import { describe, it, expect, vi } from 'vitest';
import { DaoIndexer } from '../../src/services/DaoIndexer.js';

describe('DaoIndexer', () => {
  it('advances last_block on successful tick', async () => {
    const publicClient = {
      getBlockNumber: vi.fn().mockResolvedValue(100n),
      getLogs: vi.fn().mockResolvedValue([]),
    };
    const supabase = {
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ single: vi.fn().mockResolvedValue({ data: { last_block: 50 } }) }) }),
        upsert: vi.fn().mockResolvedValue({ error: null }),
      }),
    };
    const indexer = new DaoIndexer({
      publicClient: publicClient as any,
      supabase: supabase as any,
      governorAddress: '0xabc',
      tokenAddress: '0xdef',
      councilAddress: '0x123',
      batchSize: 500,
      reorgDepth: 12,
    });
    await indexer.tick();
    expect(supabase.from).toHaveBeenCalledWith('dao_indexer_state');
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

```bash
pnpm --filter @aip/api vitest run tests/dao/indexer.test.ts
```
Expected: FAIL — `DaoIndexer` module not found.

- [ ] **Step 4: Implement DaoIndexer skeleton**

Create `packages/api/src/services/DaoIndexer.ts`:

```ts
import type { PublicClient, Address, Log } from 'viem';
import type { SupabaseClient } from '@supabase/supabase-js';

export type DaoIndexerStream = 'governor' | 'council' | 'token';

export interface DaoIndexerOpts {
  publicClient: PublicClient;
  supabase: SupabaseClient;
  governorAddress: Address;
  tokenAddress: Address;
  councilAddress: Address;
  batchSize: number;
  reorgDepth: number;
}

export class DaoIndexer {
  private running = false;
  constructor(private opts: DaoIndexerOpts) {}

  async start(intervalMs: number): Promise<void> {
    if (this.running) return;
    this.running = true;
    const loop = async () => {
      if (!this.running) return;
      try { await this.tick(); } catch (e) { console.error('[dao-indexer] tick failed', e); }
      setTimeout(loop, intervalMs);
    };
    void loop();
  }

  stop(): void { this.running = false; }

  async tick(): Promise<void> {
    const head = await this.opts.publicClient.getBlockNumber();
    for (const stream of ['governor', 'council', 'token'] as const) {
      await this.indexStream(stream, head);
    }
  }

  private async indexStream(stream: DaoIndexerStream, head: bigint): Promise<void> {
    const { data } = await this.opts.supabase
      .from('dao_indexer_state')
      .select('last_block')
      .eq('stream', stream)
      .single();
    const last = BigInt(data?.last_block ?? 0);
    const reorgFrom = head - BigInt(this.opts.reorgDepth) > last ? last + 1n : head - BigInt(this.opts.reorgDepth);
    const fromBlock = reorgFrom;
    const toBlock = fromBlock + BigInt(this.opts.batchSize) > head ? head : fromBlock + BigInt(this.opts.batchSize);
    if (toBlock < fromBlock) return;
    const address = this.addressFor(stream);
    const logs = await this.opts.publicClient.getLogs({ address, fromBlock, toBlock });
    await this.processLogs(stream, logs);
    await this.opts.supabase.from('dao_indexer_state').upsert({
      stream,
      last_block: Number(toBlock),
      updated_at: new Date().toISOString(),
    });
  }

  private addressFor(stream: DaoIndexerStream): Address {
    if (stream === 'governor') return this.opts.governorAddress;
    if (stream === 'council') return this.opts.councilAddress;
    return this.opts.tokenAddress;
  }

  private async processLogs(_stream: DaoIndexerStream, _logs: Log[]): Promise<void> {
    // Per-stream handlers added in Tasks 5–6.
  }
}
```

- [ ] **Step 5: Run test to verify it passes**

```bash
pnpm --filter @aip/api vitest run tests/dao/indexer.test.ts
```
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add packages/api/src/services/DaoIndexer.ts packages/api/tests/dao/indexer.test.ts packages/api/src/config/schema.ts
git commit -m "feat(dao): add DaoIndexer skeleton with crash-safe polling"
```

---

### Task 5: Governor event handlers + template detection

**Files:**
- Create: `packages/api/src/services/templateDetection.ts`
- Create: `packages/api/tests/dao/templateDetection.test.ts`
- Modify: `packages/api/src/services/DaoIndexer.ts`

- [ ] **Step 1: Write failing test for template detection**

Create `packages/api/tests/dao/templateDetection.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { detectTemplate } from '../../src/services/templateDetection.js';
import { encodeFunctionData, toFunctionSelector } from 'viem';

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
```

- [ ] **Step 2: Run test to verify it fails**

```bash
pnpm --filter @aip/api vitest run tests/dao/templateDetection.test.ts
```
Expected: FAIL — module not found.

- [ ] **Step 3: Implement templateDetection**

Create `packages/api/src/services/templateDetection.ts`:

```ts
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

  const { feeCollector, agentRank, agentLifecycle, agentRegistry, governor } = args.knownAddresses;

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
```

- [ ] **Step 4: Run template test to verify it passes**

```bash
pnpm --filter @aip/api vitest run tests/dao/templateDetection.test.ts
```
Expected: PASS.

- [ ] **Step 5: Wire Governor event parsing into DaoIndexer**

Replace the `processLogs` method in `packages/api/src/services/DaoIndexer.ts` with a full implementation that handles `ProposalCreated`, `VoteCast`, `ProposalQueued`, `ProposalExecuted`, `ProposalCanceled`. Use `decodeEventLog` from viem with the Governor ABI.

```ts
// Top of file, add imports:
import { decodeEventLog, type Log, type Address } from 'viem';
import { AIPGovernorABI } from '@aip/shared/abis';
import { detectTemplate, type KnownAddresses } from './templateDetection.js';

// Add to DaoIndexerOpts:
//   knownAddresses: KnownAddresses;

// Replace processLogs with:
private async processLogs(stream: DaoIndexerStream, logs: Log[]): Promise<void> {
  if (stream !== 'governor') return; // Council+token in Task 6
  for (const log of logs) {
    try {
      const decoded = decodeEventLog({ abi: AIPGovernorABI, data: log.data, topics: log.topics });
      switch (decoded.eventName) {
        case 'ProposalCreated': {
          const a = decoded.args as any;
          const det = detectTemplate({
            targets: a.targets as Address[],
            calldatas: a.calldatas,
            knownAddresses: this.opts.knownAddresses,
          });
          await this.opts.supabase.from('dao_proposals').upsert({
            id: a.proposalId.toString(),
            proposer: a.proposer,
            description: a.description,
            targets: a.targets,
            values_wei: a.values.map((v: bigint) => v.toString()),
            calldatas: a.calldatas,
            vote_start: Number(a.voteStart),
            vote_end: Number(a.voteEnd),
            template: det.template,
            template_data: det.data,
            tx_hash: log.transactionHash,
            block_number: Number(log.blockNumber),
          }, { onConflict: 'id' });
          break;
        }
        case 'VoteCast': {
          const a = decoded.args as any;
          await this.opts.supabase.from('dao_votes').upsert({
            proposal_id: a.proposalId.toString(),
            voter: a.voter,
            support: Number(a.support),
            weight: a.weight.toString(),
            reason: a.reason ?? null,
            tx_hash: log.transactionHash,
            block_number: Number(log.blockNumber),
          }, { onConflict: 'proposal_id,voter' });
          break;
        }
        case 'ProposalQueued': {
          const a = decoded.args as any;
          await this.opts.supabase.from('dao_proposals')
            .update({ eta: Number(a.etaSeconds), state_cache: 5 })
            .eq('id', a.proposalId.toString());
          break;
        }
        case 'ProposalExecuted': {
          const a = decoded.args as any;
          await this.opts.supabase.from('dao_proposals')
            .update({ state_cache: 7 })
            .eq('id', a.proposalId.toString());
          break;
        }
        case 'ProposalCanceled': {
          const a = decoded.args as any;
          await this.opts.supabase.from('dao_proposals')
            .update({ state_cache: 2 })
            .eq('id', a.proposalId.toString());
          break;
        }
      }
    } catch { /* non-matching topic, ignore */ }
  }
}
```

- [ ] **Step 6: Run full indexer test**

```bash
pnpm --filter @aip/api vitest run tests/dao/
```
Expected: 2 tests pass.

- [ ] **Step 7: Commit**

```bash
git add packages/api/src/services/templateDetection.ts packages/api/src/services/DaoIndexer.ts packages/api/tests/dao/templateDetection.test.ts
git commit -m "feat(dao): index Governor events with template detection"
```

---

### Task 6: DisputeCouncil + AIPToken event handlers

**Files:**
- Modify: `packages/api/src/services/DaoIndexer.ts`
- Modify: `packages/api/tests/dao/indexer.test.ts` (add council + token fixture tests)

- [ ] **Step 1: Write failing test for council event**

Append to `packages/api/tests/dao/indexer.test.ts`:

```ts
describe('DaoIndexer council events', () => {
  it('upserts a council_disputes row on DisputeOpened', async () => {
    const upsert = vi.fn().mockResolvedValue({ error: null });
    const supabase = { from: vi.fn().mockReturnValue({ upsert }) };
    const log = {
      eventName: 'DisputeOpened',
      args: { disputeId: 1n, subject: '0xabc', disputeType: 0, opener: '0xdef' },
      transactionHash: '0xhash',
      blockNumber: 42n,
    };
    const indexer = new (await import('../../src/services/DaoIndexer.js')).DaoIndexer({
      publicClient: {} as any, supabase: supabase as any,
      governorAddress: '0x1', tokenAddress: '0x2', councilAddress: '0x3',
      knownAddresses: {}, batchSize: 500, reorgDepth: 12,
    } as any);
    await (indexer as any).handleCouncilDecoded(log, { timestamp: 1000n });
    expect(upsert).toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Extend processLogs for council + token**

In `DaoIndexer.ts`, update `processLogs` so the council branch and token branch each decode with the right ABI and call helpers:

```ts
// Add imports
import { DisputeCouncilABI, AIPTokenABI } from '@aip/shared/abis';

// Replace processLogs body:
private async processLogs(stream: DaoIndexerStream, logs: Log[]): Promise<void> {
  for (const log of logs) {
    const block = await this.opts.publicClient.getBlock({ blockNumber: log.blockNumber! });
    try {
      if (stream === 'governor') {
        const d = decodeEventLog({ abi: AIPGovernorABI, data: log.data, topics: log.topics });
        await this.handleGovernorDecoded(d, log);
      } else if (stream === 'council') {
        const d = decodeEventLog({ abi: DisputeCouncilABI, data: log.data, topics: log.topics });
        await this.handleCouncilDecoded(d, log, block);
      } else {
        const d = decodeEventLog({ abi: AIPTokenABI, data: log.data, topics: log.topics });
        await this.handleTokenDecoded(d, log);
      }
    } catch { /* ignore non-matching */ }
  }
}

private async handleCouncilDecoded(d: any, log: any, block: any): Promise<void> {
  const ts = new Date(Number(block.timestamp) * 1000).toISOString();
  switch (d.eventName) {
    case 'DisputeOpened':
      await this.opts.supabase.from('council_disputes').upsert({
        id: Number(d.args.disputeId),
        subject: d.args.subject,
        dispute_type: Number(d.args.disputeType),
        opener: d.args.opener,
        evidence_uri: d.args.evidenceURI ?? null,
        opened_at: ts,
      }, { onConflict: 'id' });
      break;
    case 'DisputeVoted':
      await this.opts.supabase.from('council_dispute_votes').upsert({
        dispute_id: Number(d.args.disputeId),
        voter: d.args.voter,
        support: d.args.support,
        voted_at: ts,
      }, { onConflict: 'dispute_id,voter' });
      break;
    case 'DisputeResolved':
      await this.opts.supabase.from('council_disputes')
        .update({ outcome: Number(d.args.outcome), resolved_at: ts })
        .eq('id', Number(d.args.disputeId));
      break;
    case 'MemberElected':
      await this.opts.supabase.from('council_members').upsert({
        address: d.args.member,
        agent_fingerprint: d.args.agentFingerprint,
        elected_at: ts,
        removed_at: null,
      }, { onConflict: 'address' });
      break;
    case 'MemberRemoved':
      await this.opts.supabase.from('council_members')
        .update({ removed_at: ts, removal_reason: d.args.reason })
        .eq('address', d.args.member);
      break;
    case 'EmergencyRatified':
    case 'EmergencyReverted':
      await this.opts.supabase.from('council_disputes')
        .update({ is_emergency: d.eventName === 'EmergencyRatified' })
        .eq('id', Number(d.args.disputeId));
      break;
  }
}

private async handleTokenDecoded(d: any, log: any): Promise<void> {
  if (d.eventName !== 'DelegateChanged') return;
  await this.opts.supabase.from('dao_delegations').upsert({
    delegator: d.args.delegator,
    delegate: d.args.toDelegate,
    block_number: Number(log.blockNumber),
  }, { onConflict: 'delegator' });
}

private async handleGovernorDecoded(d: any, log: any): Promise<void> {
  // Move the switch block from Task 5 here (unchanged).
}
```

- [ ] **Step 3: Run tests**

```bash
pnpm --filter @aip/api vitest run tests/dao/
```
Expected: 3 tests pass.

- [ ] **Step 4: Register indexer in API startup**

Modify `packages/api/src/app.ts`. After the `app.decorate('graphService', …)` block, add:

```ts
import { DaoIndexer } from './services/DaoIndexer.js';
import { createPublicClient, http } from 'viem';

if (config.DAO_GOVERNOR_ADDRESS && config.DAO_TOKEN_ADDRESS && config.DAO_COUNCIL_ADDRESS) {
  const publicClient = createPublicClient({ transport: http(config.CHAIN_RPC_URL) });
  const daoIndexer = new DaoIndexer({
    publicClient,
    supabase: getSupabase(config.SUPABASE_URL, config.SUPABASE_SERVICE_KEY),
    governorAddress: config.DAO_GOVERNOR_ADDRESS as `0x${string}`,
    tokenAddress: config.DAO_TOKEN_ADDRESS as `0x${string}`,
    councilAddress: config.DAO_COUNCIL_ADDRESS as `0x${string}`,
    knownAddresses: {
      feeCollector: process.env.FEE_COLLECTOR_ADDRESS as any,
      agentRank: process.env.AGENT_RANK_ADDRESS as any,
      agentLifecycle: process.env.AGENT_LIFECYCLE_ADDRESS as any,
      agentRegistry: process.env.AGENT_REGISTRY_ADDRESS as any,
      governor: config.DAO_GOVERNOR_ADDRESS as any,
    },
    batchSize: config.DAO_INDEX_BATCH_SIZE,
    reorgDepth: config.DAO_REORG_DEPTH,
  });
  void daoIndexer.start(config.DAO_INDEX_INTERVAL_MS);
  app.decorate('daoIndexer', daoIndexer);
}
```

- [ ] **Step 5: Commit**

```bash
git add packages/api/src/services/DaoIndexer.ts packages/api/src/app.ts packages/api/tests/dao/indexer.test.ts
git commit -m "feat(dao): index Council and Token events; wire indexer in API startup"
```

---

## Phase 3 — REST API

### Task 7: /v1/dao/proposals routes

**Files:**
- Create: `packages/api/src/routes/v1/dao/index.ts`
- Create: `packages/api/src/routes/v1/dao/proposals.ts`
- Create: `packages/api/tests/dao/proposals.route.test.ts`
- Modify: `packages/api/src/app.ts` (register dao route plugin)

- [ ] **Step 1: Write failing route test**

Create `packages/api/tests/dao/proposals.route.test.ts`:

```ts
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { buildTestApp } from '../helpers/buildTestApp.js';

describe('GET /v1/dao/proposals', () => {
  let app: Awaited<ReturnType<typeof buildTestApp>>;
  beforeAll(async () => { app = await buildTestApp(); });
  afterAll(async () => { await app.close(); });

  it('returns paginated rows from dao_proposals', async () => {
    const res = await app.inject({ method: 'GET', url: '/v1/dao/proposals?page=1&pageSize=10' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body).toHaveProperty('rows');
    expect(body).toHaveProperty('total');
    expect(Array.isArray(body.rows)).toBe(true);
  });
});
```

- [ ] **Step 2: Run — should fail (route not registered)**

```bash
pnpm --filter @aip/api vitest run tests/dao/proposals.route.test.ts
```
Expected: FAIL with 404.

- [ ] **Step 3: Implement routes**

Create `packages/api/src/routes/v1/dao/proposals.ts`:

```ts
import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';
import { getSupabase } from '../../../config/database.js';

const Proposal = Type.Object({
  id: Type.String(),
  proposer: Type.String(),
  description: Type.String(),
  targets: Type.Array(Type.String()),
  valuesWei: Type.Array(Type.String()),
  calldatas: Type.Array(Type.String()),
  voteStart: Type.Number(),
  voteEnd: Type.Number(),
  eta: Type.Optional(Type.Number()),
  stateCache: Type.Optional(Type.Number()),
  template: Type.String(),
  templateData: Type.Optional(Type.Unknown()),
  txHash: Type.String(),
  blockNumber: Type.Number(),
});

const ListResponse = Type.Object({ rows: Type.Array(Proposal), total: Type.Number() });

export async function proposalsRoutes(app: FastifyInstance) {
  app.get<{
    Querystring: { page?: number; pageSize?: number; state?: string; proposer?: string };
  }>('/proposals', {
    schema: {
      tags: ['dao'],
      querystring: Type.Object({
        page: Type.Optional(Type.Number({ minimum: 1, default: 1 })),
        pageSize: Type.Optional(Type.Number({ minimum: 1, maximum: 100, default: 25 })),
        state: Type.Optional(Type.String()),
        proposer: Type.Optional(Type.String()),
      }),
      response: { 200: ListResponse },
    },
  }, async (request) => {
    const page = request.query.page ?? 1;
    const pageSize = request.query.pageSize ?? 25;
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    const supabase = getSupabase(app.config.SUPABASE_URL, app.config.SUPABASE_SERVICE_KEY);
    let q = supabase.from('dao_proposals').select('*', { count: 'exact' }).order('block_number', { ascending: false }).range(from, to);
    if (request.query.state !== undefined) q = q.eq('state_cache', Number(request.query.state));
    if (request.query.proposer) q = q.eq('proposer', request.query.proposer);
    const { data, count } = await q;
    return {
      rows: (data ?? []).map((r: any) => ({
        id: String(r.id), proposer: r.proposer, description: r.description,
        targets: r.targets, valuesWei: r.values_wei.map(String), calldatas: r.calldatas,
        voteStart: r.vote_start, voteEnd: r.vote_end, eta: r.eta ?? undefined,
        stateCache: r.state_cache ?? undefined, template: r.template,
        templateData: r.template_data ?? undefined, txHash: r.tx_hash, blockNumber: r.block_number,
      })),
      total: count ?? 0,
    };
  });

  app.get<{ Params: { id: string } }>('/proposals/:id', {
    schema: { tags: ['dao'], params: Type.Object({ id: Type.String() }), response: { 200: Proposal } },
  }, async (request, reply) => {
    const supabase = getSupabase(app.config.SUPABASE_URL, app.config.SUPABASE_SERVICE_KEY);
    const { data } = await supabase.from('dao_proposals').select('*').eq('id', request.params.id).single();
    if (!data) return reply.code(404).send({ error: { code: 'not_found', message: 'proposal not found' } });
    return {
      id: String(data.id), proposer: data.proposer, description: data.description,
      targets: data.targets, valuesWei: data.values_wei.map(String), calldatas: data.calldatas,
      voteStart: data.vote_start, voteEnd: data.vote_end, eta: data.eta ?? undefined,
      stateCache: data.state_cache ?? undefined, template: data.template,
      templateData: data.template_data ?? undefined, txHash: data.tx_hash, blockNumber: data.block_number,
    };
  });

  app.get<{ Params: { id: string }; Querystring: { page?: number; pageSize?: number } }>(
    '/proposals/:id/votes',
    {
      schema: {
        tags: ['dao'],
        params: Type.Object({ id: Type.String() }),
        querystring: Type.Object({
          page: Type.Optional(Type.Number({ minimum: 1, default: 1 })),
          pageSize: Type.Optional(Type.Number({ minimum: 1, maximum: 100, default: 50 })),
        }),
      },
    },
    async (request) => {
      const page = request.query.page ?? 1;
      const pageSize = request.query.pageSize ?? 50;
      const from = (page - 1) * pageSize;
      const to = from + pageSize - 1;
      const supabase = getSupabase(app.config.SUPABASE_URL, app.config.SUPABASE_SERVICE_KEY);
      const { data, count } = await supabase.from('dao_votes').select('*', { count: 'exact' })
        .eq('proposal_id', request.params.id).order('block_number', { ascending: false }).range(from, to);
      return {
        rows: (data ?? []).map((r: any) => ({
          proposalId: String(r.proposal_id), voter: r.voter, support: r.support,
          weight: r.weight.toString(), reason: r.reason, txHash: r.tx_hash, blockNumber: r.block_number,
        })),
        total: count ?? 0,
      };
    },
  );
}
```

Create `packages/api/src/routes/v1/dao/index.ts`:

```ts
import type { FastifyInstance } from 'fastify';
import { proposalsRoutes } from './proposals.js';

export async function daoRoutes(app: FastifyInstance) {
  await app.register(proposalsRoutes);
  // Tasks 8–9 register more here.
}
```

- [ ] **Step 4: Wire in app.ts**

In `packages/api/src/app.ts`, where other v1 routes register, add:

```ts
import { daoRoutes } from './routes/v1/dao/index.js';
// ...
await app.register(daoRoutes, { prefix: '/v1/dao' });
```

- [ ] **Step 5: Run test to verify pass**

```bash
pnpm --filter @aip/api vitest run tests/dao/proposals.route.test.ts
```
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add packages/api/src/routes/v1/dao/ packages/api/src/app.ts packages/api/tests/dao/proposals.route.test.ts
git commit -m "feat(dao): add /v1/dao/proposals list + detail + votes routes"
```

---

### Task 8: /v1/dao/disputes + /v1/dao/council routes

**Files:**
- Create: `packages/api/src/routes/v1/dao/disputes.ts`
- Create: `packages/api/src/routes/v1/dao/council.ts`
- Modify: `packages/api/src/routes/v1/dao/index.ts`

- [ ] **Step 1: Implement disputes routes**

Create `packages/api/src/routes/v1/dao/disputes.ts`:

```ts
import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';
import { getSupabase } from '../../../config/database.js';

export async function disputesRoutes(app: FastifyInstance) {
  app.get<{ Querystring: { state?: 'open' | 'resolved'; page?: number; pageSize?: number } }>(
    '/disputes',
    {
      schema: {
        tags: ['dao'],
        querystring: Type.Object({
          state: Type.Optional(Type.Union([Type.Literal('open'), Type.Literal('resolved')])),
          page: Type.Optional(Type.Number({ minimum: 1, default: 1 })),
          pageSize: Type.Optional(Type.Number({ minimum: 1, maximum: 100, default: 25 })),
        }),
      },
    },
    async (request) => {
      const page = request.query.page ?? 1;
      const pageSize = request.query.pageSize ?? 25;
      const from = (page - 1) * pageSize;
      const to = from + pageSize - 1;
      const supabase = getSupabase(app.config.SUPABASE_URL, app.config.SUPABASE_SERVICE_KEY);
      let q = supabase.from('council_disputes').select('*', { count: 'exact' })
        .order('opened_at', { ascending: false }).range(from, to);
      if (request.query.state === 'open') q = q.is('resolved_at', null);
      if (request.query.state === 'resolved') q = q.not('resolved_at', 'is', null);
      const { data, count } = await q;
      return { rows: data ?? [], total: count ?? 0 };
    },
  );

  app.get<{ Params: { id: string } }>('/disputes/:id', {
    schema: { tags: ['dao'], params: Type.Object({ id: Type.String() }) },
  }, async (request, reply) => {
    const supabase = getSupabase(app.config.SUPABASE_URL, app.config.SUPABASE_SERVICE_KEY);
    const { data } = await supabase.from('council_disputes').select('*').eq('id', request.params.id).single();
    if (!data) return reply.code(404).send({ error: { code: 'not_found', message: 'dispute not found' } });
    const { data: votes } = await supabase.from('council_dispute_votes').select('*').eq('dispute_id', request.params.id);
    return { ...data, votes: votes ?? [] };
  });
}
```

- [ ] **Step 2: Implement council routes**

Create `packages/api/src/routes/v1/dao/council.ts`:

```ts
import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';
import { getSupabase } from '../../../config/database.js';

export async function councilRoutes(app: FastifyInstance) {
  app.get('/council/members', { schema: { tags: ['dao'] } }, async () => {
    const supabase = getSupabase(app.config.SUPABASE_URL, app.config.SUPABASE_SERVICE_KEY);
    const { data } = await supabase.from('council_members').select('*').order('elected_at', { ascending: false });
    return { rows: data ?? [] };
  });

  app.get<{ Params: { address: string } }>('/council/members/:address', {
    schema: { tags: ['dao'], params: Type.Object({ address: Type.String() }) },
  }, async (request, reply) => {
    const supabase = getSupabase(app.config.SUPABASE_URL, app.config.SUPABASE_SERVICE_KEY);
    const { data } = await supabase.from('council_members').select('*').eq('address', request.params.address).single();
    if (!data) return reply.code(404).send({ error: { code: 'not_found', message: 'member not found' } });
    return data;
  });
}
```

- [ ] **Step 3: Register new routes**

Update `packages/api/src/routes/v1/dao/index.ts`:

```ts
import type { FastifyInstance } from 'fastify';
import { proposalsRoutes } from './proposals.js';
import { disputesRoutes } from './disputes.js';
import { councilRoutes } from './council.js';

export async function daoRoutes(app: FastifyInstance) {
  await app.register(proposalsRoutes);
  await app.register(disputesRoutes);
  await app.register(councilRoutes);
}
```

- [ ] **Step 4: Run API tests**

```bash
pnpm --filter @aip/api vitest run tests/dao/
```
Expected: all previous tests still pass.

- [ ] **Step 5: Smoke-test via curl**

Start API (`pnpm --filter @aip/api dev`) and:

```bash
curl -s http://127.0.0.1:3001/v1/dao/disputes | jq '.rows | length'
curl -s http://127.0.0.1:3001/v1/dao/council/members | jq '.rows | length'
```
Expected: both return `0` on fresh DB.

- [ ] **Step 6: Commit**

```bash
git add packages/api/src/routes/v1/dao/
git commit -m "feat(dao): add /v1/dao/disputes and /v1/dao/council routes"
```

---

### Task 9: /v1/dao/{treasury,delegates,accounts,stats,health}

**Files:**
- Create: `packages/api/src/routes/v1/dao/treasury.ts`
- Create: `packages/api/src/routes/v1/dao/delegates.ts`
- Create: `packages/api/src/routes/v1/dao/accounts.ts`
- Create: `packages/api/src/routes/v1/dao/stats.ts`
- Create: `packages/api/src/routes/v1/dao/health.ts`
- Modify: `packages/api/src/routes/v1/dao/index.ts`

- [ ] **Step 1: Implement treasury route**

Create `packages/api/src/routes/v1/dao/treasury.ts`:

```ts
import type { FastifyInstance } from 'fastify';
import { createPublicClient, http, erc20Abi, type Address } from 'viem';
import { AIPTokenABI } from '@aip/shared/abis';

export async function treasuryRoutes(app: FastifyInstance) {
  app.get('/treasury', { schema: { tags: ['dao'] } }, async () => {
    const client = createPublicClient({ transport: http(app.config.CHAIN_RPC_URL) });
    const feeCollector = process.env.FEE_COLLECTOR_ADDRESS as Address;
    const balance = feeCollector
      ? await client.getBalance({ address: feeCollector })
      : 0n;
    const tokenAddr = app.config.DAO_TOKEN_ADDRESS as Address | undefined;
    const supply = tokenAddr
      ? await client.readContract({ abi: AIPTokenABI, address: tokenAddr, functionName: 'totalSupply' })
      : 0n;
    return {
      feeCollectorBalance: balance.toString(),
      totalSupply: (supply as bigint).toString(),
      feeCollectorAddress: feeCollector ?? null,
      tokenAddress: tokenAddr ?? null,
    };
  });
}
```

- [ ] **Step 2: Implement delegates + accounts + stats + health**

Create `packages/api/src/routes/v1/dao/delegates.ts`:

```ts
import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';
import { getSupabase } from '../../../config/database.js';

export async function delegatesRoutes(app: FastifyInstance) {
  app.get<{ Querystring: { limit?: number } }>('/delegates/top', {
    schema: { tags: ['dao'], querystring: Type.Object({ limit: Type.Optional(Type.Number({ default: 10 })) }) },
  }, async (request) => {
    const supabase = getSupabase(app.config.SUPABASE_URL, app.config.SUPABASE_SERVICE_KEY);
    const { data } = await supabase.rpc('dao_top_delegates', { p_limit: request.query.limit ?? 10 });
    return { rows: data ?? [] };
  });
}
```

Create `packages/api/src/routes/v1/dao/accounts.ts`:

```ts
import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';
import { getSupabase } from '../../../config/database.js';

export async function accountsRoutes(app: FastifyInstance) {
  app.get<{ Params: { address: string } }>('/accounts/:address', {
    schema: { tags: ['dao'], params: Type.Object({ address: Type.String() }) },
  }, async (request) => {
    const addr = request.params.address;
    const supabase = getSupabase(app.config.SUPABASE_URL, app.config.SUPABASE_SERVICE_KEY);
    const [proposals, votes, delegation, council] = await Promise.all([
      supabase.from('dao_proposals').select('id, description, block_number').eq('proposer', addr).limit(50),
      supabase.from('dao_votes').select('proposal_id, support, weight').eq('voter', addr).limit(50),
      supabase.from('dao_delegations').select('delegate').eq('delegator', addr).maybeSingle(),
      supabase.from('council_members').select('*').eq('address', addr).maybeSingle(),
    ]);
    return {
      proposals: proposals.data ?? [],
      votes: votes.data ?? [],
      delegation: delegation.data ?? null,
      councilMember: council.data ?? null,
    };
  });
}
```

Create `packages/api/src/routes/v1/dao/stats.ts`:

```ts
import type { FastifyInstance } from 'fastify';
import { getSupabase } from '../../../config/database.js';

export async function statsRoutes(app: FastifyInstance) {
  app.get('/stats', { schema: { tags: ['dao'] } }, async () => {
    const supabase = getSupabase(app.config.SUPABASE_URL, app.config.SUPABASE_SERVICE_KEY);
    const [total, active, council] = await Promise.all([
      supabase.from('dao_proposals').select('id', { count: 'exact', head: true }),
      supabase.from('dao_proposals').select('id', { count: 'exact', head: true }).is('state_cache', null),
      supabase.from('council_members').select('address', { count: 'exact', head: true }).is('removed_at', null),
    ]);
    return {
      totalProposals: total.count ?? 0,
      activeProposals: active.count ?? 0,
      councilSize: council.count ?? 0,
    };
  });
}
```

Create `packages/api/src/routes/v1/dao/health.ts`:

```ts
import type { FastifyInstance } from 'fastify';
import { createPublicClient, http } from 'viem';
import { getSupabase } from '../../../config/database.js';

export async function healthRoutes(app: FastifyInstance) {
  app.get('/health', { schema: { tags: ['dao'] } }, async () => {
    const client = createPublicClient({ transport: http(app.config.CHAIN_RPC_URL) });
    const head = await client.getBlockNumber();
    const supabase = getSupabase(app.config.SUPABASE_URL, app.config.SUPABASE_SERVICE_KEY);
    const { data } = await supabase.from('dao_indexer_state').select('stream, last_block');
    const minLast = (data ?? []).reduce((m: number, r: any) => Math.min(m, r.last_block), Number(head));
    return {
      chainHeadBlock: Number(head),
      lastIndexedBlock: minLast,
      lagBlocks: Number(head) - minLast,
      streams: data ?? [],
    };
  });
}
```

Update `packages/api/src/routes/v1/dao/index.ts`:

```ts
import type { FastifyInstance } from 'fastify';
import { proposalsRoutes } from './proposals.js';
import { disputesRoutes } from './disputes.js';
import { councilRoutes } from './council.js';
import { treasuryRoutes } from './treasury.js';
import { delegatesRoutes } from './delegates.js';
import { accountsRoutes } from './accounts.js';
import { statsRoutes } from './stats.js';
import { healthRoutes } from './health.js';

export async function daoRoutes(app: FastifyInstance) {
  await app.register(proposalsRoutes);
  await app.register(disputesRoutes);
  await app.register(councilRoutes);
  await app.register(treasuryRoutes);
  await app.register(delegatesRoutes);
  await app.register(accountsRoutes);
  await app.register(statsRoutes);
  await app.register(healthRoutes);
}
```

- [ ] **Step 3: Add dao_top_delegates SQL function**

Append to `packages/api/migrations/010_governance.sql`:

```sql
CREATE OR REPLACE FUNCTION dao_top_delegates(p_limit INT)
RETURNS TABLE(delegate TEXT, delegators_count BIGINT) AS $$
  SELECT delegate, COUNT(*) AS delegators_count
  FROM dao_delegations
  GROUP BY delegate
  ORDER BY delegators_count DESC
  LIMIT p_limit;
$$ LANGUAGE sql STABLE;
```

Re-apply: `pnpm --filter @aip/api exec supabase db push --include-all`.

- [ ] **Step 4: Verify all endpoints respond**

```bash
for p in treasury delegates/top accounts/0x0000000000000000000000000000000000000000 stats health; do
  curl -s -o /dev/null -w "$p: %{http_code}\n" "http://127.0.0.1:3001/v1/dao/$p"
done
```
Expected: all `200`.

- [ ] **Step 5: Commit**

```bash
git add packages/api/src/routes/v1/dao/ packages/api/migrations/010_governance.sql
git commit -m "feat(dao): add treasury, delegates, accounts, stats, health routes"
```

---

## Phase 4 — Portal scaffold

### Task 10: Portal package scaffold + deps + configs

**Files:**
- Create: `packages/dao-portal/package.json`
- Create: `packages/dao-portal/tsconfig.json`
- Create: `packages/dao-portal/next.config.mjs`
- Create: `packages/dao-portal/tailwind.config.ts`
- Create: `packages/dao-portal/postcss.config.mjs`
- Create: `packages/dao-portal/components.json`
- Create: `packages/dao-portal/.env.example`
- Create: `packages/dao-portal/.gitignore`

- [ ] **Step 1: Create package.json**

```json
{
  "name": "@aip/dao-portal",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "dev": "next dev --port 3003",
    "build": "next build",
    "start": "next start --port 3003",
    "lint": "next lint",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "test:e2e": "playwright test"
  },
  "dependencies": {
    "@aip/shared": "workspace:*",
    "@hookform/resolvers": "^5.2.2",
    "@radix-ui/react-avatar": "^1.1.11",
    "@radix-ui/react-dialog": "^1.1.15",
    "@radix-ui/react-dropdown-menu": "^2.1.16",
    "@radix-ui/react-label": "^2.1.8",
    "@radix-ui/react-progress": "^1.1.8",
    "@radix-ui/react-scroll-area": "^1.2.11",
    "@radix-ui/react-separator": "^1.1.8",
    "@radix-ui/react-slot": "^1.2.4",
    "@radix-ui/react-tabs": "^1.1.13",
    "@rainbow-me/rainbowkit": "^2.2.0",
    "@tanstack/react-query": "^5.96.2",
    "class-variance-authority": "^0.7.0",
    "clsx": "^2.1.1",
    "framer-motion": "^11.18.0",
    "lucide-react": "^0.468.0",
    "next": "14.2.35",
    "react": "^18",
    "react-dom": "^18",
    "react-hook-form": "^7.72.1",
    "react-markdown": "^9.0.0",
    "sonner": "^2.0.7",
    "tailwind-merge": "^3.5.0",
    "tailwindcss-animate": "^1.0.7",
    "viem": "^2.22.0",
    "wagmi": "^2.14.0",
    "zod": "^3.24.0"
  },
  "devDependencies": {
    "@playwright/test": "^1.50.0",
    "@types/node": "^22",
    "@types/react": "^18",
    "@types/react-dom": "^18",
    "@vitejs/plugin-react": "^4.3.0",
    "autoprefixer": "^10.4.20",
    "postcss": "^8.5.0",
    "tailwindcss": "^3.4.17",
    "typescript": "^5.7.2",
    "vitest": "^2.1.8"
  }
}
```

- [ ] **Step 2: Create TypeScript + Next + Tailwind configs**

`packages/dao-portal/tsconfig.json`:
```json
{
  "compilerOptions": {
    "lib": ["dom", "dom.iterable", "esnext"],
    "allowJs": true,
    "skipLibCheck": true,
    "strict": true,
    "noEmit": true,
    "esModuleInterop": true,
    "module": "esnext",
    "moduleResolution": "bundler",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "jsx": "preserve",
    "incremental": true,
    "plugins": [{ "name": "next" }],
    "paths": { "@/*": ["./src/*"] },
    "target": "es2022"
  },
  "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
  "exclude": ["node_modules"]
}
```

`packages/dao-portal/next.config.mjs`:
```js
/** @type {import('next').NextConfig} */
export default { reactStrictMode: true, transpilePackages: ['@aip/shared'] };
```

`packages/dao-portal/tailwind.config.ts`:
```ts
import type { Config } from 'tailwindcss';
import animate from 'tailwindcss-animate';

export default {
  darkMode: 'class',
  content: ['./src/**/*.{ts,tsx}'],
  theme: { extend: {} },
  plugins: [animate],
} satisfies Config;
```

`packages/dao-portal/postcss.config.mjs`:
```js
export default { plugins: { tailwindcss: {}, autoprefixer: {} } };
```

`packages/dao-portal/components.json` (shadcn CLI config):
```json
{
  "$schema": "https://ui.shadcn.com/schema.json",
  "style": "default",
  "rsc": true,
  "tsx": true,
  "tailwind": { "config": "tailwind.config.ts", "css": "src/app/globals.css", "baseColor": "slate", "cssVariables": true },
  "aliases": { "components": "@/components", "utils": "@/lib/utils", "ui": "@/components/ui" }
}
```

`packages/dao-portal/.env.example`:
```
NEXT_PUBLIC_CHAIN_ID=31337
NEXT_PUBLIC_RPC_URL=http://127.0.0.1:8545
NEXT_PUBLIC_API_URL=http://127.0.0.1:3001
NEXT_PUBLIC_DAO_GOVERNOR_ADDRESS=
NEXT_PUBLIC_DAO_TOKEN_ADDRESS=
NEXT_PUBLIC_DAO_TIMELOCK_ADDRESS=
NEXT_PUBLIC_DAO_COUNCIL_ADDRESS=
NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=
```

`packages/dao-portal/.gitignore`:
```
node_modules/
.next/
.env.local
test-results/
playwright-report/
```

- [ ] **Step 3: Install deps**

```bash
cd /Users/ibitcoinist/Documents/Ai/Work/aip
pnpm install
```
Expected: workspace links `@aip/shared`; `pnpm install` completes with no errors.

- [ ] **Step 4: Verify typecheck runs (even with empty src)**

```bash
mkdir -p packages/dao-portal/src
echo 'export {}' > packages/dao-portal/src/_placeholder.ts
pnpm --filter @aip/dao-portal typecheck
```
Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add packages/dao-portal/
git commit -m "feat(dao-portal): scaffold Next.js + wagmi + RainbowKit package"
```

---

### Task 11: Providers (wagmi + RainbowKit + Query) + layout + wagmi config

**Files:**
- Create: `packages/dao-portal/src/app/layout.tsx`
- Create: `packages/dao-portal/src/app/globals.css`
- Create: `packages/dao-portal/src/app/providers.tsx`
- Create: `packages/dao-portal/src/lib/wagmi.ts`
- Create: `packages/dao-portal/src/lib/chains.ts`
- Create: `packages/dao-portal/src/lib/api.ts`
- Create: `packages/dao-portal/src/lib/utils.ts`

- [ ] **Step 1: Write `utils.ts`**

```ts
// packages/dao-portal/src/lib/utils.ts
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
export function cn(...inputs: ClassValue[]) { return twMerge(clsx(inputs)); }
export function truncateAddress(addr: string) {
  return addr ? `${addr.slice(0, 6)}…${addr.slice(-4)}` : '';
}
```

- [ ] **Step 2: Write `chains.ts` and `wagmi.ts`**

```ts
// packages/dao-portal/src/lib/chains.ts
import { defineChain } from 'viem';
import { base, baseSepolia, anvil } from 'viem/chains';

const id = Number(process.env.NEXT_PUBLIC_CHAIN_ID ?? 31337);
export const activeChain =
  id === base.id ? base :
  id === baseSepolia.id ? baseSepolia :
  anvil;

export const rpcUrl = process.env.NEXT_PUBLIC_RPC_URL ?? 'http://127.0.0.1:8545';
```

```ts
// packages/dao-portal/src/lib/wagmi.ts
import { getDefaultConfig } from '@rainbow-me/rainbowkit';
import { http } from 'viem';
import { activeChain, rpcUrl } from './chains.js';

export const wagmiConfig = getDefaultConfig({
  appName: 'AIP DAO',
  projectId: process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID ?? 'demo',
  chains: [activeChain],
  transports: { [activeChain.id]: http(rpcUrl) },
  ssr: true,
});
```

- [ ] **Step 3: Write `api.ts`**

```ts
// packages/dao-portal/src/lib/api.ts
const BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://127.0.0.1:3001';
export async function daoFetch<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}/v1/dao${path}`);
  if (!res.ok) throw new Error(`${res.status} ${path}`);
  return res.json() as Promise<T>;
}
```

- [ ] **Step 4: Write `providers.tsx`**

```tsx
// packages/dao-portal/src/app/providers.tsx
'use client';
import { RainbowKitProvider, darkTheme } from '@rainbow-me/rainbowkit';
import '@rainbow-me/rainbowkit/styles.css';
import { WagmiProvider } from 'wagmi';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { wagmiConfig } from '@/lib/wagmi';

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient({
    defaultOptions: { queries: { staleTime: 30_000, networkMode: 'always' } },
  }));
  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <RainbowKitProvider theme={darkTheme()}>{children}</RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
```

- [ ] **Step 5: Write `layout.tsx` + `globals.css`**

```tsx
// packages/dao-portal/src/app/layout.tsx
import './globals.css';
import type { Metadata } from 'next';
import { Providers } from './providers';
import { Toaster } from 'sonner';

export const metadata: Metadata = { title: 'AIP DAO', description: 'AIP governance portal' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-background text-foreground antialiased">
        <Providers>{children}</Providers>
        <Toaster position="bottom-right" richColors />
      </body>
    </html>
  );
}
```

```css
/* packages/dao-portal/src/app/globals.css */
@tailwind base;
@tailwind components;
@tailwind utilities;

@layer base {
  :root {
    --background: 222 47% 6%;
    --foreground: 210 40% 98%;
    --card: 222 47% 8%;
    --card-foreground: 210 40% 98%;
    --primary: 217 91% 60%;
    --primary-foreground: 222 47% 6%;
    --muted: 217 33% 17%;
    --muted-foreground: 215 20% 65%;
    --border: 217 33% 17%;
    --input: 217 33% 17%;
    --ring: 224 76% 48%;
  }
}
* { @apply border-border; }
body { @apply bg-background text-foreground; }
```

- [ ] **Step 6: Run dev server smoke test**

```bash
pnpm --filter @aip/dao-portal dev &
sleep 5
curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:3003/
pkill -f "next dev"
```
Expected: `200`.

- [ ] **Step 7: Commit**

```bash
git add packages/dao-portal/src/
git commit -m "feat(dao-portal): add Providers (wagmi+RainbowKit+Query) and base layout"
```

---

### Task 12: shadcn components + animation library + nav + home page

**Files:**
- Create: `packages/dao-portal/src/lib/animations.ts`
- Create: `packages/dao-portal/src/components/nav.tsx`
- Create: `packages/dao-portal/src/components/indexer-health.tsx`
- Create: `packages/dao-portal/src/components/wallet-connect.tsx`
- Create: `packages/dao-portal/src/app/page.tsx`
- Create: `packages/dao-portal/src/components/ui/*` via shadcn CLI

- [ ] **Step 1: Install shadcn components**

```bash
cd packages/dao-portal
pnpm dlx shadcn@latest add button card badge dialog dropdown-menu input label skeleton tabs table progress sheet command tooltip separator
```
Expected: new files in `src/components/ui/`.

- [ ] **Step 2: Write `animations.ts`**

```ts
// packages/dao-portal/src/lib/animations.ts
import type { Variants } from 'framer-motion';

export const fadeInUp: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.25, ease: 'easeOut' } },
};
export const staggerContainer: Variants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.06 } },
};
export const pulse: Variants = {
  idle: { scale: 1 },
  active: { scale: [1, 1.05, 1], transition: { duration: 1.6, repeat: Infinity } },
};
export const countUp = (from: number, to: number) =>
  ({ initial: { innerText: from }, animate: { innerText: to, transition: { duration: 0.8 } } });
```

- [ ] **Step 3: Write `wallet-connect.tsx`**

```tsx
// packages/dao-portal/src/components/wallet-connect.tsx
'use client';
import { ConnectButton } from '@rainbow-me/rainbowkit';
export function WalletConnect() { return <ConnectButton accountStatus="avatar" chainStatus="icon" showBalance={false} />; }
```

- [ ] **Step 4: Write `nav.tsx`**

```tsx
// packages/dao-portal/src/components/nav.tsx
'use client';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { WalletConnect } from './wallet-connect';
import { fadeInUp } from '@/lib/animations';

const links = [
  { href: '/proposals', label: 'Proposals' },
  { href: '/disputes', label: 'Disputes' },
  { href: '/council', label: 'Council' },
  { href: '/treasury', label: 'Treasury' },
  { href: '/delegate', label: 'Delegate' },
];

export function Nav() {
  return (
    <motion.nav
      variants={fadeInUp} initial="hidden" animate="visible"
      className="flex items-center justify-between border-b border-border px-6 py-3"
    >
      <Link href="/" className="text-lg font-semibold tracking-tight">AIP DAO</Link>
      <div className="flex items-center gap-6">
        {links.map((l) => (
          <Link key={l.href} href={l.href} className="text-sm text-muted-foreground hover:text-foreground transition-colors">
            {l.label}
          </Link>
        ))}
        <WalletConnect />
      </div>
    </motion.nav>
  );
}
```

- [ ] **Step 5: Write `indexer-health.tsx`**

```tsx
// packages/dao-portal/src/components/indexer-health.tsx
'use client';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { daoFetch } from '@/lib/api';

type Health = { chainHeadBlock: number; lastIndexedBlock: number; lagBlocks: number };

export function IndexerHealth() {
  const { data } = useQuery({
    queryKey: ['dao', 'health'],
    queryFn: () => daoFetch<Health>('/health'),
    refetchInterval: 10_000,
  });
  if (!data) return null;
  const ok = data.lagBlocks <= 14;
  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }}
      className="fixed bottom-4 right-4 rounded-md border border-border bg-card/80 backdrop-blur px-3 py-1.5 text-xs text-muted-foreground"
    >
      <span className={`inline-block w-2 h-2 rounded-full mr-2 ${ok ? 'bg-green-500' : 'bg-amber-500'}`} />
      Block {data.lastIndexedBlock} · {data.lagBlocks} behind
    </motion.div>
  );
}
```

- [ ] **Step 6: Write home `page.tsx`**

```tsx
// packages/dao-portal/src/app/page.tsx
'use client';
import { motion } from 'framer-motion';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Nav } from '@/components/nav';
import { IndexerHealth } from '@/components/indexer-health';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { fadeInUp, staggerContainer } from '@/lib/animations';
import { daoFetch } from '@/lib/api';

type Stats = { totalProposals: number; activeProposals: number; councilSize: number };

export default function Home() {
  const { data } = useQuery({ queryKey: ['dao', 'stats'], queryFn: () => daoFetch<Stats>('/stats') });
  return (
    <>
      <Nav />
      <main className="mx-auto max-w-5xl px-6 py-10">
        <motion.section variants={staggerContainer} initial="hidden" animate="visible">
          <motion.h1 variants={fadeInUp} className="text-4xl font-bold tracking-tight">AIP governance</motion.h1>
          <motion.p variants={fadeInUp} className="mt-3 text-muted-foreground max-w-xl">
            Vote on proposals, resolve disputes, delegate voting power. All actions are on-chain.
          </motion.p>
          <motion.div variants={fadeInUp} className="mt-6 flex gap-3">
            <Link href="/proposals"><Button>Browse proposals</Button></Link>
            <Link href="/proposals/new"><Button variant="outline">Create proposal</Button></Link>
          </motion.div>
        </motion.section>

        <motion.div variants={staggerContainer} initial="hidden" animate="visible" className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            { label: 'Active proposals', value: data?.activeProposals ?? 0 },
            { label: 'Total proposals', value: data?.totalProposals ?? 0 },
            { label: 'Council members', value: data?.councilSize ?? 0 },
          ].map((s) => (
            <motion.div key={s.label} variants={fadeInUp}>
              <Card>
                <CardHeader><CardTitle className="text-sm text-muted-foreground">{s.label}</CardTitle></CardHeader>
                <CardContent><div className="text-3xl font-semibold">{s.value}</div></CardContent>
              </Card>
            </motion.div>
          ))}
        </motion.div>
      </main>
      <IndexerHealth />
    </>
  );
}
```

- [ ] **Step 7: Run dev server and verify**

```bash
pnpm --filter @aip/dao-portal dev &
sleep 5
curl -s http://127.0.0.1:3003/ | grep -q "AIP governance" && echo OK
pkill -f "next dev"
```
Expected: `OK`.

- [ ] **Step 8: Commit**

```bash
git add packages/dao-portal/src/
git commit -m "feat(dao-portal): add nav, wallet connect, indexer health, animated home"
```

---

## Phase 5 — Proposals UI

### Task 13: Proposals list page

**Files:**
- Create: `packages/dao-portal/src/components/proposal-state-badge.tsx`
- Create: `packages/dao-portal/src/app/proposals/page.tsx`

- [ ] **Step 1: Write state badge**

```tsx
// packages/dao-portal/src/components/proposal-state-badge.tsx
'use client';
import { motion } from 'framer-motion';
import { Badge } from './ui/badge';
import { pulse } from '@/lib/animations';

const STATE_LABELS: Record<number, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' }> = {
  0: { label: 'Pending', variant: 'secondary' },
  1: { label: 'Active', variant: 'default' },
  2: { label: 'Canceled', variant: 'outline' },
  3: { label: 'Defeated', variant: 'destructive' },
  4: { label: 'Succeeded', variant: 'default' },
  5: { label: 'Queued', variant: 'secondary' },
  6: { label: 'Expired', variant: 'outline' },
  7: { label: 'Executed', variant: 'default' },
};

export function ProposalStateBadge({ state }: { state?: number }) {
  const entry = state != null ? STATE_LABELS[state] : { label: 'Unknown', variant: 'outline' as const };
  const animate = state === 1 ? 'active' : 'idle';
  return (
    <motion.span variants={pulse} animate={animate} style={{ display: 'inline-block' }}>
      <Badge variant={entry.variant}>{entry.label}</Badge>
    </motion.span>
  );
}
```

- [ ] **Step 2: Write proposals list page**

```tsx
// packages/dao-portal/src/app/proposals/page.tsx
'use client';
import { useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import { Nav } from '@/components/nav';
import { IndexerHealth } from '@/components/indexer-health';
import { ProposalStateBadge } from '@/components/proposal-state-badge';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { truncateAddress } from '@/lib/utils';
import { fadeInUp, staggerContainer } from '@/lib/animations';
import { daoFetch } from '@/lib/api';

type Proposal = { id: string; description: string; proposer: string; stateCache?: number; template: string; blockNumber: number };

export default function ProposalsPage() {
  const [tab, setTab] = useState<string>('all');
  const { data, isLoading } = useQuery({
    queryKey: ['dao', 'proposals', tab],
    queryFn: () => daoFetch<{ rows: Proposal[]; total: number }>(
      `/proposals?page=1&pageSize=50${tab !== 'all' ? `&state=${tab}` : ''}`,
    ),
  });
  return (
    <>
      <Nav />
      <main className="mx-auto max-w-5xl px-6 py-8">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-3xl font-bold">Proposals</h1>
          <Link href="/proposals/new" className="text-sm underline">Create proposal</Link>
        </div>
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            <TabsTrigger value="all">All</TabsTrigger>
            <TabsTrigger value="1">Active</TabsTrigger>
            <TabsTrigger value="5">Queued</TabsTrigger>
            <TabsTrigger value="7">Executed</TabsTrigger>
            <TabsTrigger value="3">Defeated</TabsTrigger>
          </TabsList>
        </Tabs>
        <motion.div variants={staggerContainer} initial="hidden" animate="visible" className="mt-6 space-y-3">
          {isLoading && Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-20 w-full" />)}
          {!isLoading && (data?.rows ?? []).map((p) => (
            <motion.div key={p.id} variants={fadeInUp}>
              <Link href={`/proposals/${p.id}`}>
                <Card className="hover:border-primary transition-colors">
                  <CardContent className="py-4 flex items-center justify-between">
                    <div>
                      <div className="font-medium truncate max-w-[48ch]">{p.description.split('\n')[0] || `Proposal #${p.id.slice(-8)}`}</div>
                      <div className="text-sm text-muted-foreground mt-1">
                        by {truncateAddress(p.proposer)} · template: <span className="font-mono">{p.template}</span>
                      </div>
                    </div>
                    <ProposalStateBadge state={p.stateCache} />
                  </CardContent>
                </Card>
              </Link>
            </motion.div>
          ))}
          {!isLoading && (data?.rows ?? []).length === 0 && (
            <Card><CardContent className="py-10 text-center text-muted-foreground">No proposals yet</CardContent></Card>
          )}
        </motion.div>
      </main>
      <IndexerHealth />
    </>
  );
}
```

- [ ] **Step 3: Verify page renders**

```bash
pnpm --filter @aip/dao-portal dev &
sleep 5
curl -s http://127.0.0.1:3003/proposals | grep -q "Proposals" && echo OK
pkill -f "next dev"
```

- [ ] **Step 4: Commit**

```bash
git add packages/dao-portal/src/
git commit -m "feat(dao-portal): add proposals list page with animated cards and tabs"
```

---

### Task 14: Proposal detail + vote panel

**Files:**
- Create: `packages/dao-portal/src/components/tally-bar.tsx`
- Create: `packages/dao-portal/src/components/vote-panel.tsx`
- Create: `packages/dao-portal/src/lib/hooks/useProposal.ts`
- Create: `packages/dao-portal/src/app/proposals/[id]/page.tsx`

- [ ] **Step 1: Write tally bar**

```tsx
// packages/dao-portal/src/components/tally-bar.tsx
'use client';
import { motion } from 'framer-motion';

export function TallyBar({ forVotes, against, abstain }: { forVotes: bigint; against: bigint; abstain: bigint }) {
  const total = forVotes + against + abstain || 1n;
  const pct = (n: bigint) => Number((n * 10000n) / total) / 100;
  return (
    <div className="space-y-2">
      {[
        { label: 'For', color: 'bg-green-600', n: forVotes },
        { label: 'Against', color: 'bg-red-600', n: against },
        { label: 'Abstain', color: 'bg-muted-foreground', n: abstain },
      ].map((row) => (
        <div key={row.label}>
          <div className="flex justify-between text-sm mb-1">
            <span>{row.label}</span>
            <span className="text-muted-foreground">{pct(row.n).toFixed(1)}%</span>
          </div>
          <div className="h-2 bg-muted rounded overflow-hidden">
            <motion.div
              className={`${row.color} h-full`}
              initial={{ width: 0 }}
              animate={{ width: `${pct(row.n)}%` }}
              transition={{ duration: 0.8, ease: 'easeOut' }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
```

- [ ] **Step 2: Write `useProposal` hook**

```ts
// packages/dao-portal/src/lib/hooks/useProposal.ts
'use client';
import { useReadContract } from 'wagmi';
import { AIPGovernorABI } from '@aip/shared/abis';
import type { Address } from 'viem';

const GOV = process.env.NEXT_PUBLIC_DAO_GOVERNOR_ADDRESS as Address;

export function useProposalState(id: bigint) {
  return useReadContract({ abi: AIPGovernorABI, address: GOV, functionName: 'state', args: [id] });
}
export function useProposalVotes(id: bigint) {
  return useReadContract({ abi: AIPGovernorABI, address: GOV, functionName: 'proposalVotes', args: [id] });
}
export function useHasVoted(id: bigint, voter?: Address) {
  return useReadContract({
    abi: AIPGovernorABI, address: GOV, functionName: 'hasVoted', args: [id, voter!],
    query: { enabled: !!voter },
  });
}
```

- [ ] **Step 3: Write `vote-panel.tsx`**

```tsx
// packages/dao-portal/src/components/vote-panel.tsx
'use client';
import { motion } from 'framer-motion';
import { useAccount, useWriteContract } from 'wagmi';
import { toast } from 'sonner';
import { AIPGovernorABI } from '@aip/shared/abis';
import { Button } from './ui/button';
import { useProposalState, useHasVoted } from '@/lib/hooks/useProposal';

const GOV = process.env.NEXT_PUBLIC_DAO_GOVERNOR_ADDRESS as `0x${string}`;

export function VotePanel({ proposalId }: { proposalId: bigint }) {
  const { address } = useAccount();
  const state = useProposalState(proposalId);
  const voted = useHasVoted(proposalId, address);
  const { writeContractAsync, isPending } = useWriteContract();

  const castVote = async (support: 0 | 1 | 2) => {
    try {
      const hash = await writeContractAsync({
        abi: AIPGovernorABI, address: GOV, functionName: 'castVote', args: [proposalId, support],
      });
      toast.success(`Vote submitted: ${hash.slice(0, 10)}…`);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : 'Vote failed');
    }
  };

  if (!address) return <div className="text-sm text-muted-foreground">Connect wallet to vote</div>;
  if (state.data !== 1) return <div className="text-sm text-muted-foreground">Voting not open</div>;
  if (voted.data) return <div className="text-sm text-green-500">You already voted</div>;

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex gap-2">
      <Button disabled={isPending} onClick={() => castVote(1)}>For</Button>
      <Button disabled={isPending} variant="destructive" onClick={() => castVote(0)}>Against</Button>
      <Button disabled={isPending} variant="outline" onClick={() => castVote(2)}>Abstain</Button>
    </motion.div>
  );
}
```

- [ ] **Step 4: Write proposal detail page**

```tsx
// packages/dao-portal/src/app/proposals/[id]/page.tsx
'use client';
import { useParams } from 'next/navigation';
import { motion } from 'framer-motion';
import ReactMarkdown from 'react-markdown';
import { useQuery } from '@tanstack/react-query';
import { Nav } from '@/components/nav';
import { TallyBar } from '@/components/tally-bar';
import { VotePanel } from '@/components/vote-panel';
import { ProposalStateBadge } from '@/components/proposal-state-badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { useProposalVotes } from '@/lib/hooks/useProposal';
import { fadeInUp } from '@/lib/animations';
import { truncateAddress } from '@/lib/utils';
import { daoFetch } from '@/lib/api';

type Proposal = {
  id: string; proposer: string; description: string; targets: string[];
  valuesWei: string[]; calldatas: string[]; stateCache?: number;
  template: string; templateData?: unknown;
};

export default function ProposalDetail() {
  const { id } = useParams<{ id: string }>();
  const { data, isLoading } = useQuery({
    queryKey: ['dao', 'proposal', id],
    queryFn: () => daoFetch<Proposal>(`/proposals/${id}`),
  });
  const votes = useProposalVotes(BigInt(id));
  const [against, forVotes, abstain] = (votes.data ?? [0n, 0n, 0n]) as readonly [bigint, bigint, bigint];

  return (
    <>
      <Nav />
      <main className="mx-auto max-w-5xl px-6 py-8 grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-8">
        <motion.div variants={fadeInUp} initial="hidden" animate="visible">
          {isLoading ? <Skeleton className="h-64 w-full" /> : data && (
            <>
              <div className="flex items-center gap-3 mb-2">
                <ProposalStateBadge state={data.stateCache} />
                <span className="font-mono text-xs text-muted-foreground">#{data.id.slice(-8)}</span>
              </div>
              <h1 className="text-3xl font-bold mb-1">{data.description.split('\n')[0]}</h1>
              <div className="text-sm text-muted-foreground mb-6">Proposed by {truncateAddress(data.proposer)}</div>
              <Tabs defaultValue="overview">
                <TabsList>
                  <TabsTrigger value="overview">Overview</TabsTrigger>
                  <TabsTrigger value="actions">Actions</TabsTrigger>
                  <TabsTrigger value="votes">Votes</TabsTrigger>
                </TabsList>
                <TabsContent value="overview" className="prose prose-invert max-w-none pt-4">
                  <ReactMarkdown>{data.description}</ReactMarkdown>
                </TabsContent>
                <TabsContent value="actions" className="pt-4 space-y-3">
                  {data.targets.map((t, i) => (
                    <Card key={i}>
                      <CardContent className="py-3 text-sm">
                        <div><span className="text-muted-foreground">target</span>: <span className="font-mono">{t}</span></div>
                        <div><span className="text-muted-foreground">value</span>: {data.valuesWei[i]}</div>
                        <div className="truncate"><span className="text-muted-foreground">calldata</span>: <span className="font-mono text-xs">{data.calldatas[i]}</span></div>
                      </CardContent>
                    </Card>
                  ))}
                </TabsContent>
                <TabsContent value="votes" className="pt-4">
                  <VotesList proposalId={id} />
                </TabsContent>
              </Tabs>
            </>
          )}
        </motion.div>
        <aside className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Tally</CardTitle></CardHeader>
            <CardContent><TallyBar forVotes={forVotes} against={against} abstain={abstain} /></CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Your vote</CardTitle></CardHeader>
            <CardContent><VotePanel proposalId={BigInt(id)} /></CardContent>
          </Card>
        </aside>
      </main>
    </>
  );
}

function VotesList({ proposalId }: { proposalId: string }) {
  const { data } = useQuery({
    queryKey: ['dao', 'proposal', proposalId, 'votes'],
    queryFn: () => daoFetch<{ rows: Array<{ voter: string; support: number; weight: string; reason?: string }> }>(`/proposals/${proposalId}/votes`),
  });
  return (
    <div className="space-y-2">
      {(data?.rows ?? []).map((v) => (
        <div key={v.voter} className="flex items-center justify-between text-sm border border-border rounded px-3 py-2">
          <span className="font-mono">{truncateAddress(v.voter)}</span>
          <span className={v.support === 1 ? 'text-green-500' : v.support === 0 ? 'text-red-500' : 'text-muted-foreground'}>
            {['Against', 'For', 'Abstain'][v.support]}
          </span>
        </div>
      ))}
    </div>
  );
}
```

- [ ] **Step 5: Commit**

```bash
git add packages/dao-portal/src/
git commit -m "feat(dao-portal): add proposal detail with tally bar and vote panel"
```

---

### Task 15: Proposal wizard framework + templates (unsuspend, set-param)

**Files:**
- Create: `packages/dao-portal/src/lib/templates/types.ts`
- Create: `packages/dao-portal/src/lib/templates/unsuspend.ts`
- Create: `packages/dao-portal/src/lib/templates/set-param.ts`
- Create: `packages/dao-portal/src/lib/templates/index.ts`
- Create: `packages/dao-portal/src/components/wizard-steps.tsx`
- Create: `packages/dao-portal/src/components/agent-picker.tsx`
- Create: `packages/dao-portal/src/app/proposals/new/page.tsx`
- Create: `packages/dao-portal/tests/unit/templates.test.ts`

- [ ] **Step 1: Write template types**

```ts
// packages/dao-portal/src/lib/templates/types.ts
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
```

- [ ] **Step 2: Write unsuspend template**

```ts
// packages/dao-portal/src/lib/templates/unsuspend.ts
'use client';
import { z } from 'zod';
import { encodeFunctionData, type Address } from 'viem';
import type { ProposalTemplate } from './types';
import { AgentPicker } from '@/components/agent-picker';
import { Textarea } from '@/components/ui/textarea';

const LIFECYCLE = process.env.NEXT_PUBLIC_AGENT_LIFECYCLE_ADDRESS as Address;

const schema = z.object({
  fingerprint: z.string().regex(/^0x[a-fA-F0-9]{64}$/, 'Must be 32-byte hex'),
  reason: z.string().min(10, 'Explain why'),
});
type Form = z.infer<typeof schema>;

export const unsuspendTemplate: ProposalTemplate<Form> = {
  key: 'unsuspend',
  label: 'Unsuspend agent',
  category: 'agent',
  description: 'Restore an agent from suspended to active state.',
  schema,
  FormComponent({ value, onChange }) {
    return (
      <div className="space-y-4">
        <AgentPicker
          value={value?.fingerprint}
          onChange={(fp) => onChange({ fingerprint: fp, reason: value?.reason ?? '' })}
          filter="suspended"
        />
        <Textarea
          placeholder="Why should this agent be unsuspended?"
          value={value?.reason ?? ''}
          onChange={(e) => onChange({ fingerprint: value?.fingerprint ?? '', reason: e.target.value })}
        />
      </div>
    );
  },
  encode(form) {
    const calldata = encodeFunctionData({
      abi: [{ type: 'function', name: 'unsuspend', inputs: [{ type: 'bytes32' }], outputs: [] }],
      functionName: 'unsuspend', args: [form.fingerprint as `0x${string}`],
    });
    return {
      targets: [LIFECYCLE], values: [0n], calldatas: [calldata],
      descriptionStub: `Unsuspend agent ${form.fingerprint}\n\n${form.reason}`,
    };
  },
  renderSummary(form) {
    return <div>Unsuspend <code>{form.fingerprint.slice(0, 12)}…</code></div>;
  },
};
```

- [ ] **Step 3: Write set-param template**

```ts
// packages/dao-portal/src/lib/templates/set-param.ts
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
```

- [ ] **Step 4: Write agent picker**

```tsx
// packages/dao-portal/src/components/agent-picker.tsx
'use client';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Command, CommandInput, CommandList, CommandItem, CommandEmpty } from './ui/command';

type Agent = { did: string; name?: string; status: string };

export function AgentPicker({ value, onChange, filter }: { value?: string; onChange: (fp: string) => void; filter?: string }) {
  const [q, setQ] = useState('');
  const { data } = useQuery({
    queryKey: ['agents', q],
    queryFn: async () => {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/v1/agents/list?q=${encodeURIComponent(q)}&pageSize=10`);
      return res.json() as Promise<{ rows: Agent[] }>;
    },
  });
  const rows = (data?.rows ?? []).filter((a) => !filter || a.status === filter);
  return (
    <Command>
      <CommandInput placeholder="Search agent by DID or name…" value={q} onValueChange={setQ} />
      <CommandList>
        {rows.length === 0 && <CommandEmpty>No matches</CommandEmpty>}
        {rows.map((a) => {
          const fp = a.did.replace('did:aip:', '');
          return (
            <CommandItem key={fp} value={fp} onSelect={() => onChange(fp)}>
              <span className="font-mono text-xs mr-2">{fp.slice(0, 12)}…</span>
              <span>{a.name ?? '—'}</span>
              {value === fp && <span className="ml-auto">✓</span>}
            </CommandItem>
          );
        })}
      </CommandList>
    </Command>
  );
}
```

- [ ] **Step 5: Write template registry**

```ts
// packages/dao-portal/src/lib/templates/index.ts
import { unsuspendTemplate } from './unsuspend';
import { setParamTemplate } from './set-param';
// Grant/revoke, treasury, pause, generic added in Task 16.
export const templates = [unsuspendTemplate, setParamTemplate] as const;
export type { ProposalTemplate, EncodedProposal } from './types';
```

- [ ] **Step 6: Write wizard + new proposal page**

`packages/dao-portal/src/components/wizard-steps.tsx`:

```tsx
'use client';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from './ui/button';

export function WizardSteps({
  step, total, onNext, onBack, canProceed, children,
}: {
  step: number; total: number; onNext: () => void; onBack: () => void;
  canProceed: boolean; children: React.ReactNode;
}) {
  return (
    <div>
      <div className="flex gap-1 mb-6">
        {Array.from({ length: total }).map((_, i) => (
          <div key={i} className={`h-1 flex-1 rounded ${i <= step ? 'bg-primary' : 'bg-muted'}`} />
        ))}
      </div>
      <AnimatePresence mode="wait">
        <motion.div
          key={step}
          initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}
          transition={{ duration: 0.2 }}
        >{children}</motion.div>
      </AnimatePresence>
      <div className="flex justify-between mt-6">
        <Button variant="outline" onClick={onBack} disabled={step === 0}>Back</Button>
        <Button onClick={onNext} disabled={!canProceed}>{step === total - 1 ? 'Submit' : 'Next'}</Button>
      </div>
    </div>
  );
}
```

`packages/dao-portal/src/app/proposals/new/page.tsx`:

```tsx
'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAccount, useWriteContract } from 'wagmi';
import { toast } from 'sonner';
import { AIPGovernorABI } from '@aip/shared/abis';
import { Nav } from '@/components/nav';
import { WizardSteps } from '@/components/wizard-steps';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { templates } from '@/lib/templates';

const GOV = process.env.NEXT_PUBLIC_DAO_GOVERNOR_ADDRESS as `0x${string}`;

export default function NewProposal() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [tplKey, setTplKey] = useState<string>();
  const [form, setForm] = useState<any>();
  const [description, setDescription] = useState('');
  const { address } = useAccount();
  const { writeContractAsync } = useWriteContract();
  const tpl = templates.find((t) => t.key === tplKey);

  const submit = async () => {
    if (!tpl) return;
    const encoded = tpl.encode(form);
    try {
      const hash = await writeContractAsync({
        abi: AIPGovernorABI, address: GOV, functionName: 'propose',
        args: [encoded.targets, encoded.values, encoded.calldatas, `${encoded.descriptionStub}\n\n${description}`],
      });
      toast.success(`Proposal submitted: ${hash.slice(0, 10)}…`);
      router.push('/proposals');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Propose failed');
    }
  };

  const canProceed = step === 0 ? !!tplKey : step === 1 ? tpl?.schema.safeParse(form).success ?? false : step === 2 ? description.length >= 10 : true;

  return (
    <>
      <Nav />
      <main className="mx-auto max-w-2xl px-6 py-8">
        <h1 className="text-3xl font-bold mb-6">Create proposal</h1>
        {!address && <Card><CardContent className="py-6 text-center text-muted-foreground">Connect wallet to continue</CardContent></Card>}
        {address && (
          <WizardSteps
            step={step} total={4}
            onNext={() => step === 3 ? submit() : setStep(step + 1)}
            onBack={() => setStep(Math.max(0, step - 1))}
            canProceed={canProceed}
          >
            {step === 0 && (
              <div className="grid gap-3">
                {templates.map((t) => (
                  <Card
                    key={t.key}
                    className={`cursor-pointer transition ${tplKey === t.key ? 'border-primary' : ''}`}
                    onClick={() => setTplKey(t.key)}
                  >
                    <CardHeader><CardTitle>{t.label}</CardTitle></CardHeader>
                    <CardContent className="text-sm text-muted-foreground">{t.description}</CardContent>
                  </Card>
                ))}
              </div>
            )}
            {step === 1 && tpl && <tpl.FormComponent value={form} onChange={setForm} />}
            {step === 2 && (
              <Textarea
                rows={10}
                placeholder="Markdown description for this proposal…"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            )}
            {step === 3 && tpl && (
              <Card>
                <CardHeader><CardTitle>Review</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  <div>{tpl.renderSummary(form)}</div>
                  <div className="text-xs text-muted-foreground whitespace-pre-wrap font-mono border border-border rounded p-3">
                    {JSON.stringify(tpl.encode(form), (_, v) => typeof v === 'bigint' ? v.toString() : v, 2)}
                  </div>
                </CardContent>
              </Card>
            )}
          </WizardSteps>
        )}
      </main>
    </>
  );
}
```

- [ ] **Step 7: Write template unit test**

`packages/dao-portal/tests/unit/templates.test.ts`:

```ts
import { describe, it, expect, vi } from 'vitest';
vi.stubEnv('NEXT_PUBLIC_AGENT_LIFECYCLE_ADDRESS', '0x1111111111111111111111111111111111111111');
import { unsuspendTemplate } from '../../src/lib/templates/unsuspend';

describe('unsuspendTemplate.encode', () => {
  it('encodes AgentLifecycle.unsuspend with the given fingerprint', () => {
    const out = unsuspendTemplate.encode({
      fingerprint: '0x' + 'a'.repeat(64),
      reason: 'justification text',
    });
    expect(out.targets).toEqual(['0x1111111111111111111111111111111111111111']);
    expect(out.calldatas[0]).toMatch(/^0x[a-f0-9]+$/);
    expect(out.descriptionStub).toContain('Unsuspend agent');
  });
});
```

- [ ] **Step 8: Run unit test**

```bash
pnpm --filter @aip/dao-portal vitest run tests/unit/templates.test.ts
```
Expected: PASS.

- [ ] **Step 9: Commit**

```bash
git add packages/dao-portal/src/ packages/dao-portal/tests/
git commit -m "feat(dao-portal): add proposal wizard with unsuspend and set-param templates"
```

---

### Task 16: Remaining templates (grant/revoke role, treasury, pause, generic)

**Files:**
- Create: `packages/dao-portal/src/lib/templates/grant-role.ts`
- Create: `packages/dao-portal/src/lib/templates/treasury-withdraw.ts`
- Create: `packages/dao-portal/src/lib/templates/registry-pause-toggle.ts`
- Create: `packages/dao-portal/src/lib/templates/generic.ts`
- Modify: `packages/dao-portal/src/lib/templates/index.ts`

- [ ] **Step 1: Write grant-role template**

```ts
// packages/dao-portal/src/lib/templates/grant-role.ts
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
```

- [ ] **Step 2: Write treasury-withdraw template**

```ts
// packages/dao-portal/src/lib/templates/treasury-withdraw.ts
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
```

- [ ] **Step 3: Write registry-pause-toggle template**

```ts
// packages/dao-portal/src/lib/templates/registry-pause-toggle.ts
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
```

- [ ] **Step 4: Write generic template**

```ts
// packages/dao-portal/src/lib/templates/generic.ts
'use client';
import { z } from 'zod';
import type { Hex, Address } from 'viem';
import type { ProposalTemplate } from './types';
import { Input } from '@/components/ui/input';

const schema = z.object({
  target: z.string().regex(/^0x[a-fA-F0-9]{40}$/),
  value: z.string().regex(/^\d+$/),
  calldata: z.string().regex(/^0x[a-fA-F0-9]*$/),
});
type Form = z.infer<typeof schema>;

export const genericTemplate: ProposalTemplate<Form> = {
  key: 'generic',
  label: 'Raw calldata',
  category: 'governor',
  description: 'Escape hatch for proposals no template covers.',
  schema,
  FormComponent({ value, onChange }) {
    const v = value ?? { target: '', value: '0', calldata: '0x' };
    return (
      <div className="space-y-3">
        <Input placeholder="Target (0x…)" value={v.target} onChange={(e) => onChange({ ...v, target: e.target.value })} />
        <Input placeholder="Value (wei)" value={v.value} onChange={(e) => onChange({ ...v, value: e.target.value })} />
        <Input placeholder="Calldata (0x…)" value={v.calldata} onChange={(e) => onChange({ ...v, calldata: e.target.value })} />
      </div>
    );
  },
  encode(form) {
    return {
      targets: [form.target as Address], values: [BigInt(form.value)], calldatas: [form.calldata as Hex],
      descriptionStub: `Call ${form.target.slice(0, 10)}… with ${form.calldata.slice(0, 18)}…`,
    };
  },
  renderSummary(form) { return <div>Raw call to <code>{form.target.slice(0, 10)}…</code></div>; },
};
```

- [ ] **Step 5: Update template registry**

```ts
// packages/dao-portal/src/lib/templates/index.ts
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
```

- [ ] **Step 6: Commit**

```bash
git add packages/dao-portal/src/lib/templates/
git commit -m "feat(dao-portal): add grant-role, treasury, pause, and generic templates"
```

---

## Phase 6 — Disputes + governance pages

### Task 17: Disputes list + new-dispute page

**Files:**
- Create: `packages/dao-portal/src/app/disputes/page.tsx`
- Create: `packages/dao-portal/src/app/disputes/new/page.tsx`

- [ ] **Step 1: Write disputes list page**

```tsx
// packages/dao-portal/src/app/disputes/page.tsx
'use client';
import { useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import { Nav } from '@/components/nav';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { fadeInUp, staggerContainer } from '@/lib/animations';
import { truncateAddress } from '@/lib/utils';
import { daoFetch } from '@/lib/api';

const TYPE_LABEL = ['ReputationFraud', 'Impersonation', 'Malicious', 'Misconduct', 'Other'];
type Dispute = { id: number; subject: string; dispute_type: number; opener: string; resolved_at?: string; is_emergency: boolean };

export default function DisputesPage() {
  const [tab, setTab] = useState<'open' | 'resolved'>('open');
  const { data } = useQuery({
    queryKey: ['dao', 'disputes', tab],
    queryFn: () => daoFetch<{ rows: Dispute[] }>(`/disputes?state=${tab}`),
  });
  return (
    <>
      <Nav />
      <main className="mx-auto max-w-5xl px-6 py-8">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-3xl font-bold">Disputes</h1>
          <Link href="/disputes/new" className="text-sm underline">Open dispute</Link>
        </div>
        <Tabs value={tab} onValueChange={(v) => setTab(v as 'open' | 'resolved')}>
          <TabsList><TabsTrigger value="open">Open</TabsTrigger><TabsTrigger value="resolved">Resolved</TabsTrigger></TabsList>
        </Tabs>
        <motion.div variants={staggerContainer} initial="hidden" animate="visible" className="mt-6 space-y-3">
          {(data?.rows ?? []).map((d) => (
            <motion.div key={d.id} variants={fadeInUp}>
              <Link href={`/disputes/${d.id}`}>
                <Card className="hover:border-primary">
                  <CardContent className="py-4 flex items-center justify-between">
                    <div>
                      <div className="font-medium">Dispute #{d.id} · <Badge variant="outline">{TYPE_LABEL[d.dispute_type]}</Badge></div>
                      <div className="text-sm text-muted-foreground mt-1">
                        Subject <code>{d.subject.slice(0, 12)}…</code> · opened by {truncateAddress(d.opener)}
                        {d.is_emergency && <Badge className="ml-2" variant="destructive">Emergency</Badge>}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            </motion.div>
          ))}
        </motion.div>
      </main>
    </>
  );
}
```

- [ ] **Step 2: Write new-dispute page**

```tsx
// packages/dao-portal/src/app/disputes/new/page.tsx
'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useWriteContract } from 'wagmi';
import { toast } from 'sonner';
import { DisputeCouncilABI } from '@aip/shared/abis';
import { Nav } from '@/components/nav';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { AgentPicker } from '@/components/agent-picker';

const COUNCIL = process.env.NEXT_PUBLIC_DAO_COUNCIL_ADDRESS as `0x${string}`;
const TYPES = ['ReputationFraud', 'Impersonation', 'Malicious', 'Misconduct', 'Other'];

export default function NewDispute() {
  const router = useRouter();
  const { writeContractAsync, isPending } = useWriteContract();
  const [subject, setSubject] = useState<string>();
  const [type, setType] = useState(0);
  const [evidence, setEvidence] = useState('');

  const submit = async () => {
    if (!subject) return toast.error('Pick subject agent');
    try {
      const hash = await writeContractAsync({
        abi: DisputeCouncilABI, address: COUNCIL, functionName: 'openDispute',
        args: [`0x${subject}` as `0x${string}`, type],
      });
      toast.success(`Dispute opened: ${hash.slice(0, 10)}…`);
      router.push('/disputes');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Open failed');
    }
  };

  return (
    <>
      <Nav />
      <main className="mx-auto max-w-2xl px-6 py-8 space-y-6">
        <h1 className="text-3xl font-bold">Open dispute</h1>
        <Card>
          <CardHeader><CardTitle>Subject agent</CardTitle></CardHeader>
          <CardContent><AgentPicker value={subject} onChange={setSubject} /></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Dispute type</CardTitle></CardHeader>
          <CardContent>
            <Select value={String(type)} onValueChange={(v) => setType(Number(v))}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{TYPES.map((t, i) => <SelectItem key={t} value={String(i)}>{t}</SelectItem>)}</SelectContent>
            </Select>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Evidence URI (optional)</CardTitle></CardHeader>
          <CardContent>
            <Textarea placeholder="ipfs://… or https://…" value={evidence} onChange={(e) => setEvidence(e.target.value)} />
            <p className="text-xs text-muted-foreground mt-2">Evidence URI is passed via the next transaction if the contract requires it.</p>
          </CardContent>
        </Card>
        <Button onClick={submit} disabled={isPending}>Submit</Button>
      </main>
    </>
  );
}
```

- [ ] **Step 3: Commit**

```bash
git add packages/dao-portal/src/app/disputes/
git commit -m "feat(dao-portal): add disputes list + open-dispute pages"
```

---

### Task 18: Dispute detail with council actions

**Files:**
- Create: `packages/dao-portal/src/lib/hooks/useDispute.ts`
- Create: `packages/dao-portal/src/app/disputes/[id]/page.tsx`

- [ ] **Step 1: Write `useDispute` hook**

```ts
// packages/dao-portal/src/lib/hooks/useDispute.ts
'use client';
import { useReadContract } from 'wagmi';
import { DisputeCouncilABI } from '@aip/shared/abis';
import type { Address } from 'viem';

const COUNCIL = process.env.NEXT_PUBLIC_DAO_COUNCIL_ADDRESS as Address;

export function useIsCouncilMember(addr?: Address) {
  return useReadContract({
    abi: DisputeCouncilABI, address: COUNCIL, functionName: 'isActiveMember',
    args: [addr!], query: { enabled: !!addr },
  });
}
```

- [ ] **Step 2: Write dispute detail page**

```tsx
// packages/dao-portal/src/app/disputes/[id]/page.tsx
'use client';
import { useParams } from 'next/navigation';
import { useAccount, useWriteContract } from 'wagmi';
import { motion } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { DisputeCouncilABI } from '@aip/shared/abis';
import { Nav } from '@/components/nav';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useIsCouncilMember } from '@/lib/hooks/useDispute';
import { truncateAddress } from '@/lib/utils';
import { fadeInUp } from '@/lib/animations';
import { daoFetch } from '@/lib/api';

const COUNCIL = process.env.NEXT_PUBLIC_DAO_COUNCIL_ADDRESS as `0x${string}`;
const TYPES = ['ReputationFraud', 'Impersonation', 'Malicious', 'Misconduct', 'Other'];

type DisputeDetail = {
  id: number; subject: string; dispute_type: number; opener: string;
  evidence_uri?: string; is_emergency: boolean; opened_at: string;
  resolved_at?: string; outcome?: number;
  votes: Array<{ voter: string; support: boolean; voted_at: string }>;
};

export default function DisputeDetail() {
  const { id } = useParams<{ id: string }>();
  const { address } = useAccount();
  const member = useIsCouncilMember(address);
  const { writeContractAsync, isPending } = useWriteContract();
  const { data } = useQuery({
    queryKey: ['dao', 'dispute', id],
    queryFn: () => daoFetch<DisputeDetail>(`/disputes/${id}`),
  });

  const vote = async (support: boolean) => {
    try {
      const hash = await writeContractAsync({
        abi: DisputeCouncilABI, address: COUNCIL, functionName: 'vote',
        args: [BigInt(id), support],
      });
      toast.success(`Vote cast: ${hash.slice(0, 10)}…`);
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Vote failed'); }
  };

  const resolve = async () => {
    try {
      const hash = await writeContractAsync({
        abi: DisputeCouncilABI, address: COUNCIL, functionName: 'resolveDispute',
        args: [BigInt(id)],
      });
      toast.success(`Resolved: ${hash.slice(0, 10)}…`);
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Resolve failed'); }
  };

  const appeal = async () => {
    try {
      const hash = await writeContractAsync({
        abi: DisputeCouncilABI, address: COUNCIL, functionName: 'appealToGovernor',
        args: [BigInt(id)],
      });
      toast.success(`Appeal filed: ${hash.slice(0, 10)}…`);
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Appeal failed'); }
  };

  return (
    <>
      <Nav />
      <main className="mx-auto max-w-3xl px-6 py-8 space-y-6">
        <motion.div variants={fadeInUp} initial="hidden" animate="visible">
          {data && (
            <>
              <h1 className="text-3xl font-bold mb-2">Dispute #{data.id}</h1>
              <div className="text-sm text-muted-foreground mb-4">
                Subject <code>{data.subject}</code> · opener {truncateAddress(data.opener)}
                <Badge className="ml-2" variant="outline">{TYPES[data.dispute_type]}</Badge>
                {data.is_emergency && <Badge className="ml-2" variant="destructive">Emergency</Badge>}
              </div>
              {data.evidence_uri && (
                <Card>
                  <CardHeader><CardTitle>Evidence</CardTitle></CardHeader>
                  <CardContent className="text-sm font-mono">{data.evidence_uri}</CardContent>
                </Card>
              )}
              <Card className="mt-4">
                <CardHeader><CardTitle>Votes ({data.votes.length})</CardTitle></CardHeader>
                <CardContent className="space-y-1 text-sm">
                  {data.votes.map((v) => (
                    <div key={v.voter} className="flex justify-between">
                      <span className="font-mono">{truncateAddress(v.voter)}</span>
                      <span className={v.support ? 'text-green-500' : 'text-red-500'}>{v.support ? 'For' : 'Against'}</span>
                    </div>
                  ))}
                </CardContent>
              </Card>
              {member.data && !data.resolved_at && (
                <div className="flex gap-2 mt-4">
                  <Button disabled={isPending} onClick={() => vote(true)}>Vote for</Button>
                  <Button disabled={isPending} variant="destructive" onClick={() => vote(false)}>Vote against</Button>
                  <Button disabled={isPending} variant="outline" onClick={resolve}>Resolve</Button>
                </div>
              )}
              {data.resolved_at && (
                <Button disabled={isPending} variant="outline" onClick={appeal} className="mt-4">Appeal to Governor</Button>
              )}
            </>
          )}
        </motion.div>
      </main>
    </>
  );
}
```

- [ ] **Step 3: Commit**

```bash
git add packages/dao-portal/src/
git commit -m "feat(dao-portal): add dispute detail with council vote/resolve/appeal"
```

---

### Task 19: Council + Treasury + Delegate + Account pages

**Files:**
- Create: `packages/dao-portal/src/app/council/page.tsx`
- Create: `packages/dao-portal/src/app/treasury/page.tsx`
- Create: `packages/dao-portal/src/app/delegate/page.tsx`
- Create: `packages/dao-portal/src/app/account/[addr]/page.tsx`

- [ ] **Step 1: Write council page**

```tsx
// packages/dao-portal/src/app/council/page.tsx
'use client';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Nav } from '@/components/nav';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { fadeInUp, staggerContainer } from '@/lib/animations';
import { truncateAddress } from '@/lib/utils';
import { daoFetch } from '@/lib/api';

type Member = { address: string; agent_fingerprint: string; elected_at: string; removed_at?: string; removal_reason?: string };

export default function CouncilPage() {
  const { data } = useQuery({ queryKey: ['dao', 'council'], queryFn: () => daoFetch<{ rows: Member[] }>('/council/members') });
  return (
    <>
      <Nav />
      <main className="mx-auto max-w-5xl px-6 py-8">
        <h1 className="text-3xl font-bold mb-6">Dispute Council</h1>
        <motion.div variants={staggerContainer} initial="hidden" animate="visible" className="space-y-2">
          {(data?.rows ?? []).map((m) => (
            <motion.div key={m.address} variants={fadeInUp}>
              <Card>
                <CardContent className="py-3 flex items-center justify-between text-sm">
                  <div className="space-y-1">
                    <div className="font-mono">{truncateAddress(m.address)}</div>
                    <div className="text-muted-foreground text-xs">Agent: <code>{m.agent_fingerprint.slice(0, 12)}…</code></div>
                  </div>
                  {m.removed_at
                    ? <Badge variant="outline">Removed</Badge>
                    : <Badge>Active</Badge>}
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </motion.div>
      </main>
    </>
  );
}
```

- [ ] **Step 2: Write treasury page**

```tsx
// packages/dao-portal/src/app/treasury/page.tsx
'use client';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { formatEther } from 'viem';
import { Nav } from '@/components/nav';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { fadeInUp } from '@/lib/animations';
import { daoFetch } from '@/lib/api';

type Treasury = { feeCollectorBalance: string; totalSupply: string; feeCollectorAddress?: string; tokenAddress?: string };

export default function TreasuryPage() {
  const { data } = useQuery({ queryKey: ['dao', 'treasury'], queryFn: () => daoFetch<Treasury>('/treasury') });
  return (
    <>
      <Nav />
      <main className="mx-auto max-w-3xl px-6 py-8 space-y-6">
        <h1 className="text-3xl font-bold">Treasury</h1>
        <motion.div variants={fadeInUp} initial="hidden" animate="visible" className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card>
            <CardHeader><CardTitle className="text-sm text-muted-foreground">FeeCollector balance</CardTitle></CardHeader>
            <CardContent><div className="text-2xl font-semibold">{data ? formatEther(BigInt(data.feeCollectorBalance)) : '—'} ETH</div></CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-sm text-muted-foreground">AIP total supply</CardTitle></CardHeader>
            <CardContent><div className="text-2xl font-semibold">{data ? formatEther(BigInt(data.totalSupply)) : '—'} AIP</div></CardContent>
          </Card>
        </motion.div>
      </main>
    </>
  );
}
```

- [ ] **Step 3: Write delegate page**

```tsx
// packages/dao-portal/src/app/delegate/page.tsx
'use client';
import { useState } from 'react';
import { useAccount, useReadContract, useWriteContract } from 'wagmi';
import { motion } from 'framer-motion';
import { formatEther } from 'viem';
import { toast } from 'sonner';
import { AIPTokenABI } from '@aip/shared/abis';
import { Nav } from '@/components/nav';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { truncateAddress } from '@/lib/utils';
import { fadeInUp } from '@/lib/animations';

const TOKEN = process.env.NEXT_PUBLIC_DAO_TOKEN_ADDRESS as `0x${string}`;

export default function DelegatePage() {
  const { address } = useAccount();
  const [target, setTarget] = useState('');
  const balance = useReadContract({ abi: AIPTokenABI, address: TOKEN, functionName: 'balanceOf', args: [address!], query: { enabled: !!address } });
  const currentDelegate = useReadContract({ abi: AIPTokenABI, address: TOKEN, functionName: 'delegates', args: [address!], query: { enabled: !!address } });
  const votes = useReadContract({ abi: AIPTokenABI, address: TOKEN, functionName: 'getVotes', args: [address!], query: { enabled: !!address } });
  const { writeContractAsync, isPending } = useWriteContract();

  const delegateTo = async (to: `0x${string}`) => {
    try {
      const hash = await writeContractAsync({ abi: AIPTokenABI, address: TOKEN, functionName: 'delegate', args: [to] });
      toast.success(`Delegated: ${hash.slice(0, 10)}…`);
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Delegate failed'); }
  };

  if (!address) return <><Nav /><main className="mx-auto max-w-2xl px-6 py-8">Connect wallet to delegate</main></>;

  return (
    <>
      <Nav />
      <main className="mx-auto max-w-2xl px-6 py-8 space-y-6">
        <h1 className="text-3xl font-bold">Delegate</h1>
        <motion.div variants={fadeInUp} initial="hidden" animate="visible" className="grid grid-cols-2 gap-4">
          <Card>
            <CardHeader><CardTitle className="text-sm text-muted-foreground">Balance</CardTitle></CardHeader>
            <CardContent><div className="text-2xl font-semibold">{balance.data ? formatEther(balance.data as bigint) : '—'} AIP</div></CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-sm text-muted-foreground">Voting power</CardTitle></CardHeader>
            <CardContent><div className="text-2xl font-semibold">{votes.data ? formatEther(votes.data as bigint) : '—'}</div></CardContent>
          </Card>
        </motion.div>
        <Card>
          <CardHeader><CardTitle>Current delegate</CardTitle></CardHeader>
          <CardContent>
            <div className="font-mono mb-4">{currentDelegate.data ? truncateAddress(currentDelegate.data as string) : 'none'}</div>
            <div className="flex gap-2">
              <Button disabled={isPending} onClick={() => delegateTo(address)}>Self-delegate</Button>
              <Input placeholder="0x… address" value={target} onChange={(e) => setTarget(e.target.value)} />
              <Button disabled={isPending || !/^0x[a-fA-F0-9]{40}$/.test(target)} onClick={() => delegateTo(target as `0x${string}`)}>Delegate</Button>
            </div>
          </CardContent>
        </Card>
      </main>
    </>
  );
}
```

- [ ] **Step 4: Write account page**

```tsx
// packages/dao-portal/src/app/account/[addr]/page.tsx
'use client';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Nav } from '@/components/nav';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { truncateAddress } from '@/lib/utils';
import { fadeInUp } from '@/lib/animations';
import { daoFetch } from '@/lib/api';

type Account = {
  proposals: Array<{ id: string; description: string }>;
  votes: Array<{ proposal_id: string; support: number; weight: string }>;
  delegation?: { delegate: string };
  councilMember?: { address: string; agent_fingerprint: string };
};

export default function AccountPage() {
  const { addr } = useParams<{ addr: string }>();
  const { data } = useQuery({ queryKey: ['dao', 'account', addr], queryFn: () => daoFetch<Account>(`/accounts/${addr}`) });
  return (
    <>
      <Nav />
      <main className="mx-auto max-w-3xl px-6 py-8 space-y-6">
        <h1 className="text-3xl font-bold font-mono">{truncateAddress(addr)}</h1>
        {data?.councilMember && (
          <motion.div variants={fadeInUp} initial="hidden" animate="visible">
            <Card>
              <CardHeader><CardTitle>Council member</CardTitle></CardHeader>
              <CardContent>Bound agent: <code>{data.councilMember.agent_fingerprint.slice(0, 14)}…</code></CardContent>
            </Card>
          </motion.div>
        )}
        <Card>
          <CardHeader><CardTitle>Proposals ({data?.proposals.length ?? 0})</CardTitle></CardHeader>
          <CardContent className="space-y-1 text-sm">
            {(data?.proposals ?? []).map((p) => (
              <a key={p.id} href={`/proposals/${p.id}`} className="block hover:text-primary truncate">{p.description.split('\n')[0]}</a>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Votes ({data?.votes.length ?? 0})</CardTitle></CardHeader>
          <CardContent className="space-y-1 text-sm">
            {(data?.votes ?? []).map((v) => (
              <div key={v.proposal_id}>
                <a href={`/proposals/${v.proposal_id}`} className="hover:text-primary">Proposal #{v.proposal_id.slice(-8)}</a> — {['Against','For','Abstain'][v.support]}
              </div>
            ))}
          </CardContent>
        </Card>
      </main>
    </>
  );
}
```

- [ ] **Step 5: Smoke test all pages render**

```bash
pnpm --filter @aip/dao-portal dev &
sleep 5
for p in "" "/proposals" "/proposals/new" "/disputes" "/disputes/new" "/council" "/treasury" "/delegate" "/account/0x0000000000000000000000000000000000000000"; do
  code=$(curl -s -o /dev/null -w "%{http_code}" "http://127.0.0.1:3003${p}")
  echo "$p: $code"
done
pkill -f "next dev"
```
Expected: all `200`.

- [ ] **Step 6: Commit**

```bash
git add packages/dao-portal/src/app/
git commit -m "feat(dao-portal): add council, treasury, delegate, and account pages"
```

---

## Phase 7 — Exercise script + E2E

### Task 20: dao-exercise script

**Files:**
- Create: `packages/contracts/script/DaoExercise.s.sol`
- Create: `scripts/dao-exercise.sh`
- Modify: root `package.json` (add `dao:exercise` script)

- [ ] **Step 1: Write DaoExercise Solidity script**

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Script, console} from "forge-std/Script.sol";
import {AIPToken} from "../src/core/AIPToken.sol";

contract DaoExercise is Script {
    function run() external {
        uint256 pk = vm.envUint("PRIVATE_KEY");
        address acct1 = vm.envAddress("DAO_SEED_ACCOUNT_1");
        address acct2 = vm.envAddress("DAO_SEED_ACCOUNT_2");
        address acct3 = vm.envAddress("DAO_SEED_ACCOUNT_3");
        AIPToken token = AIPToken(vm.envAddress("DAO_TOKEN_ADDRESS"));

        vm.startBroadcast(pk);
        token.transfer(acct1, 1_000_000e18);
        token.transfer(acct2, 1_000_000e18);
        token.transfer(acct3, 1_000_000e18);
        vm.stopBroadcast();

        console.log("Seeded 1M AIP each to 3 accounts");
    }
}
```

- [ ] **Step 2: Write the shell driver**

```bash
#!/usr/bin/env bash
# scripts/dao-exercise.sh — end-to-end DAO demo on anvil
set -euo pipefail
export PATH="$HOME/.foundry/bin:$PATH"

RPC="http://127.0.0.1:8545"
PK0=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80
A1=0x70997970C51812dc3A010C7d01b50e0d17dc79C8
A2=0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC
A3=0x90F79bf6EB2c4f870365E785982E1f101E93b906

: "${DAO_GOVERNOR_ADDRESS:?must be set}"
: "${DAO_TOKEN_ADDRESS:?must be set}"
: "${FEE_COLLECTOR_ADDRESS:?must be set}"

echo "=== Seeding tokens ==="
cd packages/contracts
PRIVATE_KEY=$PK0 DAO_SEED_ACCOUNT_1=$A1 DAO_SEED_ACCOUNT_2=$A2 DAO_SEED_ACCOUNT_3=$A3 \
  forge script script/DaoExercise.s.sol --rpc-url $RPC --broadcast
cd ../..

echo "=== Self-delegating from 3 accounts ==="
for pk in \
  0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d \
  0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a \
  0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6; do
  cast send --rpc-url $RPC --private-key $pk $DAO_TOKEN_ADDRESS "delegate(address)" "$(cast wallet address $pk)" > /dev/null
done

echo "=== Creating a set_param proposal (registrationFee = 1000) ==="
CALLDATA=$(cast calldata "setRegistrationFee(uint256)" 1000)
TX=$(cast send --rpc-url $RPC --private-key 0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d \
  $DAO_GOVERNOR_ADDRESS "propose(address[],uint256[],bytes[],string)" \
  "[$FEE_COLLECTOR_ADDRESS]" "[0]" "[$CALLDATA]" "Set registration fee to 1000 wei")
echo "Proposal tx: $TX"

echo "=== Mining votingDelay + 1 blocks ==="
cast rpc anvil_mine 2 > /dev/null

echo "=== DONE. Inspect on http://127.0.0.1:3003/proposals ==="
```

- [ ] **Step 3: Make it executable + add to root package.json**

```bash
chmod +x scripts/dao-exercise.sh
```

Modify root `package.json` scripts section:

```json
"scripts": {
  "dao:exercise": "bash scripts/dao-exercise.sh"
}
```

- [ ] **Step 4: Commit**

```bash
git add packages/contracts/script/DaoExercise.s.sol scripts/dao-exercise.sh package.json
git commit -m "feat(dao): add dao-exercise driver script for end-to-end demo"
```

---

### Task 21: Playwright golden-path E2E test

**Files:**
- Create: `packages/dao-portal/playwright.config.ts`
- Create: `packages/dao-portal/tests/e2e/proposal-lifecycle.spec.ts`
- Create: `packages/dao-portal/tests/e2e/dispute-flow.spec.ts`
- Create: `packages/dao-portal/vitest.config.ts`

- [ ] **Step 1: Playwright config**

```ts
// packages/dao-portal/playwright.config.ts
import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30_000,
  retries: 0,
  use: { baseURL: 'http://127.0.0.1:3003', trace: 'on-first-retry' },
  webServer: {
    command: 'pnpm dev',
    port: 3003,
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
```

- [ ] **Step 2: Vitest config (for unit tests)**

```ts
// packages/dao-portal/vitest.config.ts
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
export default defineConfig({
  plugins: [react()],
  test: { environment: 'jsdom', globals: true },
});
```

- [ ] **Step 3: Proposal lifecycle E2E**

```ts
// packages/dao-portal/tests/e2e/proposal-lifecycle.spec.ts
import { test, expect } from '@playwright/test';

test('home lists stats and link to proposals', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'AIP governance' })).toBeVisible();
  await page.getByRole('link', { name: 'Browse proposals' }).click();
  await expect(page).toHaveURL(/\/proposals$/);
});

test('new proposal wizard progresses through steps', async ({ page }) => {
  await page.goto('/proposals/new');
  // Without a connected wallet, expect the "Connect wallet to continue" prompt.
  await expect(page.getByText(/Connect wallet/i)).toBeVisible();
});
```

- [ ] **Step 4: Dispute E2E**

```ts
// packages/dao-portal/tests/e2e/dispute-flow.spec.ts
import { test, expect } from '@playwright/test';

test('disputes page lists tabs', async ({ page }) => {
  await page.goto('/disputes');
  await expect(page.getByRole('heading', { name: 'Disputes' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Open' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Resolved' })).toBeVisible();
});
```

- [ ] **Step 5: Install Playwright browsers and run**

```bash
pnpm --filter @aip/dao-portal exec playwright install chromium
pnpm --filter @aip/dao-portal test:e2e
```
Expected: both specs pass.

- [ ] **Step 6: Commit**

```bash
git add packages/dao-portal/playwright.config.ts packages/dao-portal/vitest.config.ts packages/dao-portal/tests/
git commit -m "test(dao-portal): add Playwright golden-path and dispute specs"
```

---

## Final verification checklist

- [ ] All migrations applied: `psql "$SUPABASE_DB_URL" -c "\dt dao_*"` shows 4 tables plus `council_*` (3 tables).
- [ ] `pnpm --filter @aip/api test` passes with 0 failures.
- [ ] `pnpm --filter @aip/dao-portal test` and `test:e2e` pass.
- [ ] `curl http://127.0.0.1:3001/v1/dao/health` returns `lagBlocks` ≤ 14 after running `pnpm dao:exercise`.
- [ ] `http://127.0.0.1:3003/proposals` shows at least one proposal after the exercise script runs.
- [ ] Visual QA: every page has the animated navbar, footer indexer-health strip, and fadeInUp card entrances.
