# DAO Portal Design

**Status:** Approved for planning
**Date:** 2026-04-18
**Supersedes:** N/A
**Related:** `2026-04-15-dao-governance-design.md` (governance contracts)

## Goal

Build a public web portal where AIP token holders, Dispute Council members, and anyone else interacting with AIP can participate in on-chain governance: viewing and creating proposals, casting votes, delegating voting power, opening and resolving disputes against agents, and monitoring protocol parameters and treasury.

## Context

The AIP governance stack is already implemented at the contract level: `AIPToken` (ERC20Votes), `AIPGovernor` (OZ Governor + TimelockController), `DisputeCouncil`, and `Constants.GOVERNANCE_ROLE` gates across the core protocol. `DeployGovernance.s.sol` exists but has not yet been run on any environment, and there is no UI today for any of this. All governance interactions currently require direct contract calls via Foundry, Etherscan, or Tally.

This portal is distinct from the existing admin dashboard (`packages/admin`). The admin dashboard handles off-chain platform operations (invites, audit log, agent read-views) with TOTP-gated staff sessions. The DAO portal is inherently public: any wallet can read; token holders and council members can act on-chain. Mixing the two into one surface would couple incompatible trust models.

## Non-goals (v1)

- Email, webhook, or push notifications on proposal lifecycle events.
- Treasury analytics beyond current balance and last 50 withdrawals.
- Multi-chain or cross-chain proposal mirroring.
- Collaborative proposal drafts.
- A dedicated Dispute Council member election UI (election happens via normal Governor proposals using `grant_role`-style encoding; a purpose-built wizard can come later).
- Token distribution, airdrop, or vesting UI.
- IPFS pinning for proposal descriptions (v1 stores markdown inline in the `ProposalCreated` event).

## Architecture

### New package

`packages/dao-portal` — Next.js 14 App Router application served on port `:3003`. Conventions mirror `packages/admin`:

- shadcn/ui components, Tailwind, Lucide icons. Every interactive surface uses shadcn primitives (Dialog, Sheet, DropdownMenu, Command, Toast, Tabs, Progress, Card, etc.) — no bespoke buttons, modals, or menus.
- **Framer Motion** for interactive animations: page transitions (fade + slight Y translation), tally-bar count-up, vote-cast confirmation bounce, proposal state-badge pulse when active, dispute evidence reveal slide, wallet-connect modal ease-out. Respects `prefers-reduced-motion`.
- TanStack Query v5 for server state (indexer REST responses).
- `@sinclair/typebox` for form validation shared with the Fastify API.
- No session authentication and no TOTP. All write actions are wallet-signed on-chain transactions.

### Wallet and chain

- `wagmi` v2 + `viem` for contract interaction.
- **RainbowKit** for wallet connection UI (chosen over ConnectKit for better WalletConnect v2 UX and dark-mode polish). Supports MetaMask, Coinbase Wallet, WalletConnect, Rabby, and generic EIP-6963 injected providers.
- Single active chain per deployment, driven by `NEXT_PUBLIC_CHAIN_ID`. Dev uses Anvil (31337), staging/prod target Base and Base-Sepolia.

### Read strategy

Hybrid: authoritative on-chain reads for state that changes during active voting, indexer-backed reads for everything else.

- **Direct RPC (via wagmi hooks):** current proposal state, current vote tallies, user's own has-voted status, queued execution time, timelock delay, current token balance, current delegation target.
- **Indexer REST (`/v1/dao/*`):** proposal lists with filters, historical votes, dispute history, council roster, treasury history, leaderboards.

This combination avoids stale-cache bugs during active voting while still offering fast lists, search, and filtering for the long tail.

### Write strategy

All writes are direct on-chain transactions via `useWriteContract`. The user signs in their connected wallet. The indexer catches up from emitted events. The portal has no write endpoints.

### Data flow

```
User → dao-portal (Next.js :3003)
       ├─ wagmi/viem RPC ─→ AIPGovernor / DisputeCouncil / AIPToken / Timelock
       └─ TanStack Query → GET /v1/dao/*  ─→  Fastify API  ─→  Supabase
                                                  ↑
                                              dao-indexer (background loop in API)
                                                  ↑
                                              eth_getLogs (Governor, Council, Token events)
```

## Data model

New migration `packages/api/migrations/010_governance.sql` adds the following tables. All tables are read-only from user-facing code; only the indexer writes (service-role client). RLS `USING (true)` for SELECT since the underlying data is already public on-chain.

### `dao_proposals`

One row per proposal.

```sql
id               NUMERIC(78,0) PRIMARY KEY,         -- numeric proposal ID from Governor
proposer         TEXT NOT NULL,
description      TEXT NOT NULL,              -- full markdown from event (inline, not IPFS)
targets          TEXT[] NOT NULL,
values_wei       NUMERIC(78,0)[] NOT NULL,         -- 'values' is reserved in SQL; use values_wei
calldatas        TEXT[] NOT NULL,            -- hex-encoded
vote_start       BIGINT NOT NULL,
vote_end         BIGINT NOT NULL,
eta              BIGINT,                     -- set on ProposalQueued
state_cache      SMALLINT,                   -- non-authoritative cache; RPC is source of truth
template         TEXT NOT NULL,              -- 'unsuspend'|'set_param'|'grant_role'|'revoke_role'|
                                             -- 'treasury_withdraw'|'registry_pause_toggle'|'generic'
template_data    JSONB,                      -- decoded fields per template, for nice rendering
tx_hash          TEXT NOT NULL,
block_number     BIGINT NOT NULL,
created_at       TIMESTAMPTZ NOT NULL
```

### `dao_votes`

One row per `VoteCast` / `VoteCastWithParams`.

```sql
proposal_id   NUMERIC(78,0) NOT NULL REFERENCES dao_proposals(id),
voter         TEXT NOT NULL,
support       SMALLINT NOT NULL,             -- 0=against, 1=for, 2=abstain
weight        NUMERIC(78,0) NOT NULL,              -- voting power in wei
reason        TEXT,
tx_hash       TEXT NOT NULL,
block_number  BIGINT NOT NULL,
PRIMARY KEY (proposal_id, voter)
```

### `dao_delegations`

Latest delegate per holder, from `DelegateChanged`.

```sql
delegator     TEXT PRIMARY KEY,
delegate      TEXT NOT NULL,
block_number  BIGINT NOT NULL
```

### `council_members`

From `MemberElected` / `MemberRemoved`.

```sql
address            TEXT PRIMARY KEY,
agent_fingerprint  TEXT NOT NULL,            -- soulbound binding
elected_at         TIMESTAMPTZ NOT NULL,
removed_at         TIMESTAMPTZ,              -- NULL if active
removal_reason     TEXT
```

### `council_disputes`

From `DisputeOpened` / `DisputeResolved` / `EmergencyRatified` / `EmergencyReverted`.

```sql
id              BIGINT PRIMARY KEY,
subject         TEXT NOT NULL,               -- agent fingerprint being disputed
dispute_type    SMALLINT NOT NULL,           -- 0=AgentSuspension, 1=MachineBan (IDisputeCouncil.DisputeType)
opener          TEXT NOT NULL,
evidence_uri    TEXT,
is_emergency    BOOLEAN NOT NULL DEFAULT false,
opened_at       TIMESTAMPTZ NOT NULL,
resolved_at     TIMESTAMPTZ,
outcome         SMALLINT                     -- NULL while open; 0=Open, 1=Approved, 2=Rejected, 3=Appealed (IDisputeCouncil.DisputeStatus)
```

### `council_dispute_votes`

From `DisputeVoted`.

```sql
dispute_id  BIGINT NOT NULL REFERENCES council_disputes(id),
voter       TEXT NOT NULL,
support     BOOLEAN NOT NULL,
voted_at    TIMESTAMPTZ NOT NULL,
PRIMARY KEY (dispute_id, voter)
```

### `dao_indexer_state`

Crash-recovery cursor, one row per event stream.

```sql
stream       TEXT PRIMARY KEY,               -- 'governor'|'council'|'token'
last_block   BIGINT NOT NULL,
updated_at   TIMESTAMPTZ NOT NULL
```

## Indexer service

File: `packages/api/src/services/DaoIndexer.ts`.

Implemented as a Fastify plugin that spawns a background `setInterval` loop when the API server starts. No separate process in development — keeps `pnpm dev` simple. In production it can be extracted into a dedicated worker without changing the tables or API.

### Loop

Runs every `DAO_INDEX_INTERVAL_MS` (default 5000ms):

1. For each stream in `['governor', 'council', 'token']`:
   - `fromBlock = dao_indexer_state.last_block + 1`
   - `toBlock = min(chainHead, fromBlock + DAO_INDEX_BATCH_SIZE)` — cap at 500
   - `logs = eth_getLogs({ address, topics, fromBlock, toBlock })`
   - For each log, parse and upsert into the appropriate table (idempotent on `(tx_hash, log_index)` via `ON CONFLICT DO NOTHING`).
   - Update `dao_indexer_state.last_block = toBlock` in the same transaction as the inserts.

### Event mapping

- **Governor:**
  - `ProposalCreated` → insert into `dao_proposals`; run template detection (below).
  - `VoteCast` / `VoteCastWithParams` → insert `dao_votes`.
  - `ProposalQueued` → set `eta`, update `state_cache`.
  - `ProposalExecuted` / `ProposalCanceled` → update `state_cache`.
- **DisputeCouncil:**
  - `DisputeOpened` → insert into `council_disputes`.
  - `DisputeVoted` → insert into `council_dispute_votes`.
  - `DisputeResolved` → update `outcome`, `resolved_at`.
  - `MemberElected` / `MemberRemoved` → upsert `council_members`.
  - `EmergencyRatified` / `EmergencyReverted` → update `council_disputes.is_emergency`.
- **AIPToken:**
  - `DelegateChanged` → upsert `dao_delegations`.

### Template detection

When `ProposalCreated` fires, the indexer walks the `targets` / `calldatas` arrays and matches each `(target, selector)` pair against a known signature table:

- `(FeeCollector, setRegistrationFee(uint256))` → `template='set_param'`, data `{contract:'FeeCollector', field:'registrationFee', newValue}`
- `(FeeCollector, setTreasury(address))` → `template='set_param'`, data `{contract:'FeeCollector', field:'treasury', newValue}`
- `(FeeCollector, withdraw())` / `withdrawAmount(uint256)` → `template='treasury_withdraw'`
- `(AgentRank, setMaxEndorsements(uint256))` → `template='set_param'`, data `{contract:'AgentRank', ...}`
- `(AgentLifecycle, setInactivityThreshold(uint256))` → `template='set_param'`, data `{...}`
- `(AgentLifecycle, unsuspend(bytes32))` → `template='unsuspend'`, data `{fingerprint}`
- `(AgentRegistry, pause())` / `unpause()` → `template='registry_pause_toggle'`
- `(Governor, updateVotingDelay/Period/Threshold/Quorum(...))` → `template='set_param'`, data `{contract:'Governor', ...}`
- `(anyContract, grantRole(bytes32,address))` → `template='grant_role'`
- `(anyContract, revokeRole(bytes32,address))` → `template='revoke_role'`
- Anything else or multi-action proposals with mixed selectors → `template='generic'`.

This data is used by the frontend to render friendly proposal cards instead of raw calldata hex.

### Crash safety

The last-block update is in the same transaction as the inserts. If a batch fails mid-way, the next tick retries from the same block. Duplicate inserts are absorbed by `ON CONFLICT DO NOTHING` keyed on `(tx_hash, log_index)` (or the natural keys already shown for tables with composite PKs).

### Reorg tolerance

On each tick, re-index the last `DAO_REORG_DEPTH` blocks (default 12): delete any rows where `block_number > chainHead - 12`, then re-fetch and re-insert. Anvil does not reorg so this is a no-op in dev; Base reorgs are rare and shallow.

## REST API

All routes live under `packages/api/src/routes/v1/dao/`, are public (no auth), and use the existing project error envelope.

```
GET  /v1/dao/proposals?state=active|pending|queued|executed|defeated|expired&page=1&pageSize=25
GET  /v1/dao/proposals/:id                      → proposal row + decoded actions
GET  /v1/dao/proposals/:id/votes?page&pageSize  → paginated voter list
GET  /v1/dao/disputes?state=open|resolved
GET  /v1/dao/disputes/:id                       → dispute + council votes + subject-agent summary
GET  /v1/dao/council/members                    → active + historical council members
GET  /v1/dao/council/members/:address
GET  /v1/dao/treasury                           → current balance + last 50 withdrawals + token supply
GET  /v1/dao/delegates/top?limit=10
GET  /v1/dao/accounts/:address                  → proposals, votes, delegation, council status
GET  /v1/dao/stats                              → { activeProposals, totalProposals, councilSize, turnout30d }
GET  /v1/dao/health                             → { lastIndexedBlock, chainHeadBlock, lagBlocks }
```

Writes do not appear in this list because every write is a wallet-signed on-chain transaction. The portal never has a privileged key.

## Frontend page structure

Under `packages/dao-portal/src/app/`:

```
/                      Home — hero, live stats, active proposals preview, recent disputes
/proposals             List: tabs [Active | Pending | Queued | Executed | Defeated]
/proposals/new         Create: template picker → wizard → submit
/proposals/[id]        Detail: description, tallies, voters, queue/execute actions
/disputes              List: tabs [Open | Resolved]
/disputes/new          Open a dispute against an agent
/disputes/[id]         Detail: evidence, council votes, outcome, appeal button
/council               Council roster with bound agents and removal history
/treasury              FeeCollector balance + historical withdrawals + token supply
/delegate              Voting power + delegation target + top delegates
/account/[addr]        Public profile: proposals, votes, delegations, council status
```

### Layout

- Top nav: Proposals · Disputes · Council · Treasury · Delegate · [Connect Wallet].
- Connected-wallet dropdown: avatar, My votes, My proposals, Delegate, Disconnect.
- Footer strip shows indexer health: `Indexed to block X, N blocks behind chain head`.

### Key flows

**`/proposals/[id]`** has three primary sections:

- Overview: rendered markdown description.
- Actions: decoded target/value/calldata per action, using `template_data`.
- Votes: paginated voter list with weight and reason.

A sticky right-rail action panel shows:

- Tally bar (for / against / abstain with percentages).
- "Your vote" widget (if connected, has voting power, and proposal is active).
- Queue and Execute buttons when state permits (anyone can call these post-timelock).

**`/proposals/new`** is a multi-step wizard:

1. Pick template (6 templates plus "Generic (raw calldata)").
2. Fill the form; fields are validated against live on-chain state (e.g. `unsuspend` only lists agents currently in suspended state).
3. Write a markdown description with live preview.
4. Review: decoded human-readable summary, timelock delay, proposal threshold check, gas estimate.
5. Submit via wagmi → `Governor.propose()` → show tx status → redirect to the new proposal's detail page on confirmation.

**`/disputes/[id]`**:

- Subject agent card (name, DID, reputation, rank, state) pulled from existing `/v1/agents/summary/:fp`.
- Evidence viewer: if `evidence_uri` is IPFS, fetch and render markdown; if HTTPS, render with an "external content" warning banner.
- Voting panel, only for connected wallets where `isActiveMember(address)` is true.
- Appeal button: visible after an unfavorable resolution, within the appeal window. Clicking it pre-fills a Governor proposal that reverses the dispute's outcome (`unsuspend` if the subject was suspended, or a custom action as needed).

**`/delegate`**:

- Current voting power (token balance × delegation status).
- One-click self-delegate.
- Address input or quick-pick from top 10 delegates.

## Proposal templates

Implemented as pluggable modules in `packages/dao-portal/src/lib/templates/`:

```ts
interface ProposalTemplate {
  key: string;
  label: string;
  category: 'agent' | 'param' | 'role' | 'treasury' | 'registry' | 'governor';
  description: string;
  schema: TSchema;                          // TypeBox
  encode(form: unknown, ctx: EncodeCtx):
    { targets: Address[]; values: bigint[]; calldatas: Hex[]; descriptionStub: string };
  decode(target: Address, selector: Hex, data: Hex): TemplateData | null;
  renderSummary(data: TemplateData): ReactNode;
}
```

### The six templates

1. **`unsuspend`** — Unsuspend agent.
   - Form: agent picker (autocomplete via existing `/v1/agents/list?q=`), reason (markdown).
   - Warns if the selected agent is not currently suspended.
   - Encodes `AgentLifecycle.unsuspend(bytes32 fingerprint)`.

2. **`set_param`** — Set protocol parameter. Covers four setters.
   - Form: contract dropdown (FeeCollector / AgentRank / AgentLifecycle / Governor), field dropdown scoped to the chosen contract, new value, plus current-value display with computed delta.
   - Encodes one of: `setRegistrationFee`, `setMaxEndorsements`, `setInactivityThreshold`, or Governor `updateVotingDelay` / `updateVotingPeriod` / `updateProposalThreshold` / `updateQuorumNumerator`.

3. **`grant_role` / `revoke_role`** — Grant or revoke a role.
   - Form: action toggle, role dropdown (GUARDIAN / ORACLE / KEEPER / REGISTRAR), target contract dropdown, target address.
   - Shows current role holders derived from `RoleGranted` / `RoleRevoked` events.
   - Encodes `contract.grantRole(bytes32 role, address account)` or `revokeRole`.

4. **`treasury_withdraw`** — Withdraw from FeeCollector.
   - Form: amount (numeric or "all"), destination address.
   - Current FeeCollector balance displayed.
   - Encodes `FeeCollector.withdrawAmount(uint256)` or `withdraw()` when amount is "all".

5. **`registry_pause_toggle`** — Pause or unpause AgentRegistry.
   - Form: action toggle with current paused state shown, reason (markdown, included in description).
   - Encodes `AgentRegistry.pause()` or `AgentRegistry.unpause()`.

6. **`generic`** — Raw calldata escape hatch.
   - Form: array of actions (each: target, value, calldata hex), plus description.
   - Each action is simulated with `eth_call` before the submit button is enabled.

The Review step of every wizard shows:

- Decoded human-readable summary.
- Timelock delay notice (e.g. "Executes at least 2 days after queueing").
- Proposal threshold check with a block on submit if the connected wallet's voting power is below the threshold.
- Estimated gas.

## Dispute flow

### Opening a dispute

Page: `/disputes/new`. Form: subject agent picker, dispute type enum (ReputationFraud / Impersonation / Malicious / Misconduct / Other per `IDisputeCouncil`), evidence URI (IPFS or HTTPS), reason (markdown). On submit the portal calls `DisputeCouncil.openDispute(subject, disputeType)` via wagmi. The contract's own access control decides who may open disputes — the UI simply surfaces the revert reason if the call fails.

### Council voting

Visible on `/disputes/[id]` only when the connected wallet is an active council member (`isActiveMember(address)`). Two buttons: "Vote in favor" / "Vote against", calling `vote(disputeId, bool)`. After the configured `disputeDuration` passes and quorum is reached, anyone may call `resolveDispute(disputeId)` via a button that appears on the detail page.

### Emergency suspend

A separate action available to council members. Opens a confirm dialog, then calls `DisputeCouncil.emergencySuspend(fingerprint, reason)`. The portal shows ratification progress (`X of Y required` per the contract's configured threshold) derived from `EmergencyRatified` events and a "Ratify" button for other council members. Any council member may call `revertEmergency(disputeId)` to roll it back within the contract's revert window, surfaced as a button once the relevant events indicate the action is callable.

### Appeal

After an unfavorable resolution, the "Appeal to Governor" button calls `DisputeCouncil.appealToGovernor(disputeId)` directly — this is an explicit contract function that flags the dispute as appealed. The exact window and preconditions are enforced by the contract; the portal surfaces any revert reason. Separately, the portal also offers a "Create reversal proposal" link that pre-fills a Governor proposal using the `unsuspend` template (when the subject was suspended) or a `generic` proposal otherwise. The appeal flag and the reversal proposal are two distinct on-chain actions and the portal presents them as such.

## Testing strategy

**Contracts:** no changes. Existing Foundry tests for Governor and DisputeCouncil remain the source of truth.

**Indexer (`packages/api`):**
- Unit tests per event parser using real Anvil receipts as fixtures. Verify idempotency (the same log inserted twice produces no duplicate row). Verify reorg tolerance (re-insert the last 12 blocks after rollback).
- Integration test: spin up Anvil, run `DeployGovernance.s.sol`, propose → vote → queue → execute, assert Supabase state after each step matches expectations.

**REST API:** per-route happy-path plus 404 and malformed-input tests using the existing in-memory Supabase fixture pattern.

**Frontend (`packages/dao-portal`):**
- Vitest + React Testing Library for pure components (template wizards, voter list, tally bar, dispute card).
- Playwright for golden-path flows using wagmi's `mock` connector: connect → create proposal via wizard → cast vote → queue → execute, one run per template wizard (6), plus one for opening and resolving a dispute, plus one for delegation.

**Manual QA on dev chain:** `pnpm dao:exercise` script mirroring `contracts/script/exercise.sh`. Deploys governance, seeds tokens to three Anvil accounts, creates two proposals (one succeeds, one fails), walks through queue + execute, opens and resolves one dispute. Gives reviewers a reproducible demo state.

## Deployment sequencing

Shipped as part of this feature:

1. Migration 010 (`010_governance.sql`) applied to the dev Supabase.
2. `DeployGovernance.s.sol` executed on the dev chain; resulting addresses written to `packages/shared/src/addresses.ts` and mirrored into `.env` files (`DAO_*_ADDRESS` / `NEXT_PUBLIC_DAO_*_ADDRESS`).
3. A new `packages/contracts/script/TransferGovernance.s.sol`: revokes deployer's `GOVERNANCE_ROLE` on each core contract and grants it to the Timelock; transfers `DEFAULT_ADMIN_ROLE` on `DisputeCouncil` to the Timelock. Run once per environment after the initial deploy.
4. The indexer starts alongside the existing API via `pnpm --filter @aip/api dev`.
5. The portal runs on `:3003` via `pnpm --filter @aip/dao-portal dev`.

Mainnet and Base deployment paths are documented but not auto-executed; they require multisig and a governance-handoff review separate from this feature.

## Environment configuration

New environment variables:

| Var | Scope | Default | Purpose |
| --- | --- | --- | --- |
| `DAO_GOVERNOR_ADDRESS` | API | — | Governor contract address |
| `DAO_TOKEN_ADDRESS` | API | — | AIPToken address |
| `DAO_TIMELOCK_ADDRESS` | API | — | TimelockController address |
| `DAO_COUNCIL_ADDRESS` | API | — | DisputeCouncil address |
| `DAO_INDEX_INTERVAL_MS` | API | `5000` | Indexer poll interval |
| `DAO_INDEX_BATCH_SIZE` | API | `500` | Max blocks per eth_getLogs batch |
| `DAO_REORG_DEPTH` | API | `12` | Blocks re-scanned on each tick |
| `NEXT_PUBLIC_DAO_GOVERNOR_ADDRESS` | Frontend | — | Governor address (mirror) |
| `NEXT_PUBLIC_DAO_TOKEN_ADDRESS` | Frontend | — | Token address (mirror) |
| `NEXT_PUBLIC_DAO_TIMELOCK_ADDRESS` | Frontend | — | Timelock address (mirror) |
| `NEXT_PUBLIC_DAO_COUNCIL_ADDRESS` | Frontend | — | Council address (mirror) |
| `NEXT_PUBLIC_CHAIN_ID` | Frontend | `31337` | Active chain |
| `NEXT_PUBLIC_RPC_URL` | Frontend | `http://127.0.0.1:8545` | RPC endpoint |
| `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` | Frontend | — | WalletConnect project ID (required for WC in prod) |

## Success criteria

- A fresh reviewer can run `pnpm dao:exercise` against a clean Anvil and see two executed proposals, one open dispute, and one resolved dispute in the portal UI.
- A token holder can connect a wallet, self-delegate, create a `set_param` proposal via the wizard, vote on it, queue it after success, and execute it — all from the portal with no terminal commands needed.
- A council member can connect a wallet, see disputes where they have not yet voted, vote, and trigger resolution.
- Indexer lag (`GET /v1/dao/health.lagBlocks`) stays below `DAO_REORG_DEPTH + 2` under normal operation.
- The existing admin dashboard and API remain unaffected; the DAO portal package has no runtime dependency on `packages/admin`.
