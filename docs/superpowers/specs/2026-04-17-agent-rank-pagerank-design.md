# AgentRank: PageRank-Inspired Trust Score

## Overview

AgentRank is a new contract that computes a PageRank-inspired trust score for agents based on a graph of explicit endorsements. Unlike `AgentReputation` (which uses oracle-set metrics), AgentRank derives trust from the network itself: your rank depends on who vouches for you and how reputable those vouchers are.

**Goal:** Build a decentralized, Sybil-resistant trust score where reputation flows through the agent network — the same way Google PageRank flows through the web.

**Key design decisions:**
- `AgentReputation` remains untouched — AgentRank is a parallel, independent system
- Hybrid trust signals: explicit endorsements (primary) + interaction history (boost)
- Off-chain PageRank computation, on-chain graph storage + oracle commit
- Stake-weighted endorsements — KYC score and staking amplify endorsement weight
- Positive endorsements only — no denouncements (absence of endorsement is the negative signal)
- KYC-seeded base rank — verified agents radiate more rank into the network

## Architecture

### Dependency Chain

```
AgentKYC (verifications + stake)
    -> seeds base rank (teleportation component)
    -> weights endorsement edges (endorser credibility)
AgentActivity (interaction count)
    -> boosts endorsement edge weight (endorsements backed by real activity)
AgentRank (PageRank)
    -> final rank score (0-1000)
```

### Contracts

| Contract | Purpose |
|---|---|
| `AgentRank.sol` (new) | Endorsement graph storage, rank score storage, oracle commit |
| `IAgentRank.sol` (new) | Interface |
| `AgentReputation.sol` | Unchanged — independent oracle-driven score |
| `AgentKYC.sol` | Unchanged — read-only dependency for edge weights and rank seed |
| `AgentActivity.sol` | Unchanged — oracle reads interaction counts off-chain from events |

### Read-Only Dependencies

AgentRank reads from but never writes to:
- `IAgentRegistry` — verify agent existence and NFT ownership for endorsement auth
- `IAgentKYC` — KYC scores for edge weights and teleportation seed (read off-chain by oracle)
- `IAgentActivity` — interaction counts for edge weight boost (read off-chain by oracle)

No existing contracts are modified.

## Section 1: Endorsement Mechanics

### Endorsing

- Any active agent can endorse another active agent: `endorse(fromFingerprint, toFingerprint)`
- Both `fromFingerprint` and `toFingerprint` must be in `STATE_ACTIVE` (reverts with `AgentNotActive` otherwise)
- Caller must be the NFT owner of `fromFingerprint` (verified via `IERC721(agentRegistry).ownerOf()`)
- Cannot self-endorse (`fromFingerprint != toFingerprint`)
- Cannot endorse the same agent twice (reverts with `AlreadyEndorsed`)
- Maximum 20 outgoing endorsements per agent (configurable via `GOVERNANCE_ROLE`)

### Revoking

- `revokeEndorsement(fromFingerprint, toFingerprint)` removes the endorsement edge
- Only the endorser (owner of `fromFingerprint`) can revoke
- Frees up an endorsement slot

### On-Chain Storage

```solidity
mapping(bytes32 => EnumerableSet.Bytes32Set) _endorsements;  // outgoing per agent
mapping(bytes32 => uint256) incomingEndorsementCount;         // incoming count
```

### Edge Weight Formula (Computed Off-Chain)

```
edgeWeight(A -> B) = endorserKYCScore(A) * stakeFactor(A) * interactionBoost(A, B)

where:
  endorserKYCScore(A) = AgentKYC.getScore(A)              // 0-1000
  stakeFactor(A)      = A has active stake ? 2.0 : 1.0    // stakers count double
  interactionBoost    = min(1 + log2(interactionCount(A,B) + 1), 5.0)
                        // caps at 5x for ~31 interactions
```

**Example edge weights:**
- Level 3 KYC (800), staked, 50 interactions: `800 * 2.0 * 5.0 = 8000`
- Level 1 KYC (150), no stake, 5 interactions: `150 * 1.0 * 3.6 = 540`
- Level 0 (0), no stake, 0 interactions: `0 * 1.0 * 1.0 = 0` (worthless)

### Sybil Resistance

The stake-weighted model makes Sybil attacks economically infeasible:
- Each fake agent needs KYC verifications + 100 USDC stake to produce meaningful endorsement weight
- A Level 0 agent with no stake produces a zero-weight endorsement — it has no effect on rank
- PageRank naturally dilutes rank: if a Sybil cluster of 10 agents cross-endorse, they share rank among themselves without receiving rank from the legitimate network

## Section 2: PageRank Computation

### Algorithm (Off-Chain Oracle Service)

```
1. Build directed graph G from all Endorsed/EndorsementRevoked events
2. For each edge (A -> B), compute edgeWeight(A -> B) using formula above
3. Normalize: for each agent A, divide each outgoing edge weight by sum of A's outgoing weights
4. Initialize rank:
     rank(A) = kycScore(A) / 1000    // KYC-seeded, normalized to 0-1
5. Iterate until convergence (delta < 0.001) or max 100 iterations:
     For each agent B:
       rank(B) = (1 - d) * seed(B) + d * SUM(rank(A) * normalizedWeight(A -> B))
     where:
       d = 0.85 (damping factor, classic PageRank)
       seed(B) = kycScore(B) / totalKYCScore   // personalized teleportation
6. Scale final ranks to 0-1000 (linear mapping from [0, maxRank] -> [0, 1000])
```

### Damping Factor

`d = 0.85` means:
- 85% of an agent's rank comes from endorsements (the graph)
- 15% comes from the KYC seed (the identity floor)

A fully verified agent with zero endorsements still has a non-zero rank from its KYC seed. An unverified agent needs strong endorsements to build rank.

### Oracle Commit

```solidity
function batchUpdateRanks(
    bytes32[] calldata fingerprints,
    uint256[] calldata ranks,
    uint256 epoch
) external onlyRole(ORACLE_ROLE);
```

- `epoch` is monotonically increasing — prevents replaying stale results
- Reverts with `StaleEpoch` if `epoch <= currentEpoch`
- Stores `rankScores[fingerprint]` and updates `currentEpoch`
- Emits `RankUpdated(fingerprint, newRank, epoch)` per agent

### Computation Frequency

- Oracle runs PageRank and commits once per day
- Can also run on-demand after significant graph changes (e.g., >10 endorsements in an hour)
- `epoch` prevents double-commit within same cycle

### Verifiability

The full endorsement graph is on-chain (events + enumerable storage), so anyone can:
1. Reconstruct the graph from events
2. Fetch KYC scores and interaction counts
3. Run the identical PageRank algorithm
4. Compare their results to the oracle's committed ranks

This makes the system auditable and upgradeable to an optimistic-challenge model later.

## Section 3: Contract Interface

### IAgentRank.sol

```solidity
interface IAgentRank {
    // Endorsement management
    function endorse(bytes32 fromFingerprint, bytes32 toFingerprint) external;
    function revokeEndorsement(bytes32 fromFingerprint, bytes32 toFingerprint) external;

    // Read endorsement graph
    function getEndorsements(bytes32 fingerprint) external view returns (bytes32[] memory);
    function getIncomingEndorsementCount(bytes32 fingerprint) external view returns (uint256);
    function hasEndorsed(bytes32 from, bytes32 to) external view returns (bool);

    // Rank scores (oracle-committed)
    function getRank(bytes32 fingerprint) external view returns (uint256);
    function getDecayedRank(bytes32 fingerprint) external view returns (uint256);
    function getEpoch() external view returns (uint256);

    // Oracle commit
    function batchUpdateRanks(bytes32[] calldata fingerprints, uint256[] calldata ranks, uint256 epoch) external;

    // Governance
    function setMaxEndorsements(uint256 newMax) external;
}
```

### Roles

| Role | Functions |
|---|---|
| `ORACLE_ROLE` | `batchUpdateRanks()` |
| `GOVERNANCE_ROLE` | `setMaxEndorsements()` |
| Agent NFT owner | `endorse()`, `revokeEndorsement()` |

No new roles required.

### Events

```solidity
event Endorsed(bytes32 indexed from, bytes32 indexed to);
event EndorsementRevoked(bytes32 indexed from, bytes32 indexed to);
event RankUpdated(bytes32 indexed fingerprint, uint256 newRank, uint256 indexed epoch);
event MaxEndorsementsUpdated(uint256 oldMax, uint256 newMax);
```

### Errors

```solidity
error SelfEndorsement(bytes32 fingerprint);
error AlreadyEndorsed(bytes32 from, bytes32 to);
error NotEndorsed(bytes32 from, bytes32 to);
error MaxEndorsementsReached(bytes32 fingerprint, uint256 max);
error StaleEpoch(uint256 provided, uint256 current);
error NotAgentOwner(bytes32 fingerprint, address caller);
```

### Constants

```solidity
uint256 constant DEFAULT_MAX_ENDORSEMENTS = 20;
uint256 constant DAMPING_FACTOR_SCALED = 850;  // 0.85 * 1000
uint256 constant DAMPING_PRECISION = 1000;
```

## Section 4: Read Functions & Time Decay

### getRank(fingerprint)

Returns the raw oracle-committed rank (0-1000).

### getDecayedRank(fingerprint)

Applies the same exponential time-decay curve from `ReputationMath.applyDecay()` to the raw rank, based on time since the last oracle epoch commit. This penalizes agents between oracle updates if the oracle hasn't refreshed ranks recently.

```solidity
function getDecayedRank(bytes32 fingerprint) external view returns (uint256) {
    uint256 rawRank = rankScores[fingerprint];
    if (rawRank == 0 || lastRankTimestamp == 0) return 0;

    uint256 elapsed = block.timestamp - lastRankTimestamp;
    uint256 daysInactive = elapsed / 1 days;

    return ReputationMath.applyDecay(rawRank, daysInactive);
}
```

### getEndorsements(fingerprint)

Returns the list of agent fingerprints that this agent has endorsed (outgoing edges). Enumerable on-chain — enables full graph reconstruction.

### getIncomingEndorsementCount(fingerprint)

Returns how many agents have endorsed this fingerprint. Cheap counter, not enumerable (incoming edges are tracked by events).

## Section 5: Testing Strategy

### Unit Tests (AgentRank.t.sol)

1. **Endorsement basics:** endorse, revoke, max cap, self-endorse revert, duplicate revert
2. **Auth checks:** non-owner cannot endorse, non-owner cannot revoke
3. **Agent validation:** cannot endorse non-existent agent, cannot endorse dead/suspended agent
4. **Oracle commit:** batchUpdateRanks sets scores, stale epoch reverts, epoch increments
5. **Read functions:** getRank, getDecayedRank with time warp, getEndorsements enumeration
6. **Governance:** setMaxEndorsements updates limit, non-governance reverts
7. **Edge cases:** revoke last endorsement, endorse after revoke (re-endorse), endorsement count tracking

### Integration Tests

8. **KYC interaction:** verify that agents with different KYC levels produce different ranks after oracle commit
9. **Graph reconstruction:** emit events, read them back, verify graph matches storage
