# AIP DAO Governance Design

**Date:** 2026-04-15
**Status:** Draft
**Scope:** Protocol parameter governance + dispute resolution via elected council
**Chain:** Base (L2)

---

## 1. Overview

AIP governance consists of two independent on-chain systems:

1. **AIPGovernor** — an OpenZeppelin Governor controlling protocol parameters via `GOVERNANCE_ROLE`. Proposals execute through a `TimelockController` with a 48-hour delay.
2. **DisputeCouncil** — a 7-member elected body handling agent suspension and machine ban disputes via `GUARDIAN_ROLE`. Council members are reputation-qualified agent operators elected by Governor vote.

Both systems are additive. No changes to existing contract logic are required — only role reassignment from the current deployer/admin to the new governance contracts.

---

## 2. AIPToken

An ERC-20 governance token with voting delegation.

### Contract

- Inherits: `ERC20`, `ERC20Permit`, `ERC20Votes` (OpenZeppelin v5)
- Fixed max supply: **100,000,000 AIP**
- Minted at deployment to a distribution contract/multisig
- No mint function post-deployment (fixed supply)
- `ERC20Permit` enables gasless delegation approvals
- `ERC20Votes` tracks checkpointed voting power with delegation

### Token Distribution

| Allocation | % | Amount | Vesting |
|---|---|---|---|
| Community & Ecosystem | 35% | 35,000,000 | Unlocked over 3 years via grants/incentives |
| Treasury (DAO-controlled) | 20% | 20,000,000 | Governed by proposals post-launch |
| Agent Operator Rewards | 15% | 15,000,000 | Ongoing emissions based on reputation/activity |
| Team & Core Contributors | 15% | 15,000,000 | 1-year cliff, 3-year linear vest |
| Early Contributors / Advisors | 10% | 10,000,000 | 6-month cliff, 2-year linear vest |
| Liquidity | 5% | 5,000,000 | Unlocked at launch |

Distribution details are refineable — the contract mints full supply to a controlled address at deploy time.

---

## 3. AIPGovernor

A standard OpenZeppelin Governor controlling protocol parameter changes.

### Contract

Inherits:
- `Governor`
- `GovernorSettings`
- `GovernorCountingSimple`
- `GovernorVotes`
- `GovernorVotesQuorumFraction`
- `GovernorTimelockControl`

All OpenZeppelin v5.

### Governance Parameters

| Parameter | Value | Rationale |
|---|---|---|
| Voting delay | 1 day (7200 blocks on Base) | Time to acquire/delegate tokens after proposal |
| Voting period | 5 days | Enough time for participation without stalling |
| Proposal threshold | 10,000 AIP (0.01%) | Low enough for community proposals |
| Quorum | 4% of total supply | Standard for early-stage DAOs, adjustable via governance |
| Timelock delay | 48 hours | Matches existing production timelock spec |

### Governed Functions

The Governor controls the following via `GOVERNANCE_ROLE` through the `TimelockController`:

- `AgentRegistry.pause()` / `unpause()`
- `AgentRegistry.setMachineRegistry()`
- `AgentLifecycle.setInactivityThreshold()`
- `MachineRegistry.setMaxAgentsPerMachine()`
- `MachineRegistry.unbanMachine()` (override/appeal beyond council)
- `AgentLifecycle.unsuspend()` (override/appeal beyond council)
- Council member elections (grant/revoke `COUNCIL_ROLE`)
- Governance parameter self-updates (quorum, voting period, etc.)

---

## 4. DisputeCouncil

A purpose-built contract for fast dispute resolution by an elected council.

### Council Structure

- **Size:** 7 seats (odd number to avoid ties)
- **Election:** Governor proposals grant `COUNCIL_ROLE` to candidates
- **Eligibility:** Candidate must be an agent operator with `AgentReputation.getDecayedScore() >= 500`
- **Term length:** 6 months — Governor must pass re-election or replacement proposal before expiry
- **Inactivity removal:** Missing 3 consecutive disputes vacates the seat
- **Early removal:** Governor proposal can revoke `COUNCIL_ROLE` at any time

### Dispute Flow

```
Agent suspended / Machine banned
        |
        v
Owner calls DisputeCouncil.openDispute(agentId or machineHash)
        |  -- must pay 100 AIP bond (anti-spam, refunded if dispute succeeds)
        v
Council voting opens (48-hour window)
        |  -- each council member calls vote(disputeId, FOR/AGAINST)
        |  -- 4-of-7 threshold to pass
        v
    +---+---+
   Pass    Fail
    |       |
    v       v
Council executes       Bond forfeited to treasury.
unsuspend() or         Owner may escalate to full
unbanMachine().        Governor vote within 7-day
Bond refunded.         APPEAL_WINDOW.
```

### Dispute Parameters

| Parameter | Value | Rationale |
|---|---|---|
| Council size | 7 | Odd count, manageable for fast decisions |
| Vote threshold | 4-of-7 (simple majority) | Prevents deadlocks |
| Voting window | 48 hours | Fits within existing 72h `DISPUTE_REVIEW_PERIOD` |
| Dispute bond | 100 AIP | Anti-spam; refunded on successful dispute |
| Appeal path | Full Governor vote within `APPEAL_WINDOW` (7 days) | Safety valve against council capture |

### Council Permissions (via `GUARDIAN_ROLE`)

- `AgentLifecycle.unsuspend()` — reinstate suspended agents
- `MachineRegistry.unbanMachine()` — lift machine bans
- `AgentLifecycle.suspend()` — emergency suspension (any single council member can initiate via `emergencySuspend()`, which sets a 24h ratification deadline; if 4-of-7 council members do not call `ratifyEmergency(disputeId)` within 24h, anyone can call `revertEmergency(disputeId)` to unsuspend the agent — no keeper required)

### Events

- `DisputeOpened(uint256 indexed disputeId, address indexed opener, bytes32 subject, uint256 bond)`
- `CouncilVoteCast(uint256 indexed disputeId, address indexed member, bool support)`
- `DisputeResolved(uint256 indexed disputeId, bool approved)`
- `DisputeAppealed(uint256 indexed disputeId, uint256 governorProposalId)`
- `CouncilMemberElected(address indexed member, uint256 termEnd)`
- `CouncilMemberRemoved(address indexed member, string reason)`

---

## 5. Architecture & Integration

### Contract Dependency Graph

```
                    +-------------+
                    |  AIPToken   |
                    | (ERC20Votes)|
                    +------+------+
                           | voting power
                           v
+---------------+   +-------------+   +-------------------+
|TimelockControl|<--|AIPGovernor  |-->| DisputeCouncil    |
|               |   |             |   | (elects members)  |
+-------+-------+   +-------------+   +--------+----------+
        |                                       |
        | GOVERNANCE_ROLE                       | GUARDIAN_ROLE
        |                                       |
        v                                       v
+------------------------------------------------------+
|              Existing AIP Contracts                   |
| AgentRegistry - AgentIdentity - AgentLifecycle       |
| MachineRegistry - AgentReputation - AgentActivity    |
+------------------------------------------------------+
```

### Role Mapping (Before -> After)

| Role | Currently held by | After DAO deployment |
|---|---|---|
| `GOVERNANCE_ROLE` | Deployer / admin EOA | `TimelockController` |
| `GUARDIAN_ROLE` | Deployer / admin EOA | `DisputeCouncil` |
| `DEFAULT_ADMIN_ROLE` | Deployer | `TimelockController` |
| `REGISTRY_ROLE` | `AgentRegistry` contract | Unchanged |
| `KEEPER_ROLE` | Automated keeper bot | Unchanged |
| `ORACLE_ROLE` | Reputation oracle | Unchanged (future DAO proposal can change) |

### New Constant

Added to `Constants.sol`:

```solidity
bytes32 constant COUNCIL_ROLE = keccak256("COUNCIL_ROLE");
```

### Role Transition Plan

1. Deploy `AIPToken`, `TimelockController`, `AIPGovernor`, `DisputeCouncil`
2. Grant `GOVERNANCE_ROLE` to the `TimelockController` on all existing contracts
3. Grant `GUARDIAN_ROLE` to `DisputeCouncil` on `AgentLifecycle` and `MachineRegistry`
4. Renounce `GOVERNANCE_ROLE` and `GUARDIAN_ROLE` from deployer/admin
5. Transfer `DEFAULT_ADMIN_ROLE` to the `TimelockController`

### Subgraph Extension

New event indexing for:
- `AIPGovernor`: proposals, votes, executions
- `DisputeCouncil`: disputes, council votes, outcomes, elections

These feed into the existing explorer dashboard.

---

## 6. New Contracts Summary

| Contract | Location | LOC (est.) | Dependencies |
|---|---|---|---|
| `AIPToken.sol` | `packages/contracts/src/core/` | ~40 | OZ ERC20, ERC20Permit, ERC20Votes |
| `AIPGovernor.sol` | `packages/contracts/src/governance/` | ~80 | OZ Governor suite |
| `DisputeCouncil.sol` | `packages/contracts/src/governance/` | ~250 | AgentReputation, AgentLifecycle, MachineRegistry |
| `IAIPGovernor.sol` | `packages/contracts/src/interfaces/` | ~30 | — |
| `IDisputeCouncil.sol` | `packages/contracts/src/interfaces/` | ~50 | — |

Supporting changes:
- `Constants.sol` — add `COUNCIL_ROLE`
- `Events.sol` — add dispute/council events
- `Errors.sol` — add dispute-related errors

---

## 7. Testing Strategy

### Unit Tests (Foundry)

**AIPToken:**
- Deployment mints correct total supply
- Delegation activates voting power
- Permit signatures work for gasless delegation
- No minting after deployment

**AIPGovernor:**
- Proposal lifecycle: create, vote, queue, execute
- Voting delay and period enforced
- Quorum threshold checked (fails below 4%)
- Proposal threshold enforced (reject under 10,000 AIP)
- Timelock delay enforced on execution
- Governor calls `GOVERNANCE_ROLE` functions on existing contracts
- Non-governor calls to governed functions revert

**DisputeCouncil:**
- Only eligible agents (rep >= 500) can be elected
- Council votes: 4-of-7 passes, 3-of-7 fails
- 48-hour voting window enforced
- Dispute bond collected and refunded/forfeited correctly
- Successful dispute calls `unsuspend()` / `unbanMachine()`
- Inactivity removal after 3 missed disputes
- Emergency suspension requires 4-of-7 ratification within 24h
- Appeal escalation to Governor within `APPEAL_WINDOW`
- Term expiry prevents voting after 6 months
- Non-council members cannot vote

### Integration Tests

- Full flow: Governor elects council, agent suspended, dispute opened, council votes, agent reinstated
- Full flow: council rejects dispute, owner appeals to Governor, Governor votes, outcome applied
- Role transition: deployer renounces, only timelock/council can execute protected functions

---

## 8. Security Considerations

- Governor and token use battle-tested OZ v5 — no custom voting math
- `DisputeCouncil` is the only bespoke contract — smallest attack surface
- Reputation check on council eligibility uses `getDecayedScore()` to prevent inactive agents from holding seats
- Dispute bond prevents spam; bond amount adjustable via governance
- Appeal path to full DAO prevents council capture
- Emergency suspension auto-revert (24h) limits damage from a single rogue council member
- Role transition is one-way: once deployer renounces, there is no backdoor
- `TimelockController` 48-hour delay gives the community time to react to malicious proposals
