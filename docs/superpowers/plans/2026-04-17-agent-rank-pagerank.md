# AgentRank (PageRank) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build an on-chain endorsement graph + oracle-committed PageRank trust score for agents.

**Architecture:** `AgentRank.sol` stores explicit endorsements between agents (max 20 outgoing). An off-chain oracle computes PageRank over the endorsement graph (weighted by KYC scores, staking, and interaction history) and commits rank scores (0-1000) on-chain via `batchUpdateRanks()`. KYC scores seed the base rank. Time decay applies between oracle updates.

**Tech Stack:** Solidity 0.8.24, OpenZeppelin (AccessControl, EnumerableSet), Foundry (forge test), existing AIP contracts (AgentIdentity, AgentRegistry, AgentKYC, AgentActivity, ReputationMath)

**Spec:** `docs/superpowers/specs/2026-04-17-agent-rank-pagerank-design.md`

**Forge path:** `/Users/ibitcoinist/.foundry/bin/forge`

**Working directory:** `/Users/ibitcoinist/Documents/Ai/Work/aip`

**Contracts root:** `packages/contracts`

---

## File Structure

| File | Action | Responsibility |
|---|---|---|
| `packages/contracts/src/interfaces/IAgentRank.sol` | Create | Interface for AgentRank |
| `packages/contracts/src/core/AgentRank.sol` | Create | Endorsement graph + rank storage + oracle commit |
| `packages/contracts/src/utils/Events.sol` | Modify | Add 4 new events |
| `packages/contracts/src/utils/Errors.sol` | Modify | Add 6 new errors |
| `packages/contracts/src/utils/Constants.sol` | Modify | Add 3 new constants |
| `packages/contracts/test/unit/AgentRank.t.sol` | Create | Full unit test suite |
| `packages/contracts/test/helpers/TestSetup.sol` | Modify | Deploy AgentRank in shared setup |

---

### Task 1: Add Constants, Errors, and Events

**Files:**
- Modify: `packages/contracts/src/utils/Constants.sol`
- Modify: `packages/contracts/src/utils/Errors.sol`
- Modify: `packages/contracts/src/utils/Events.sol`

- [ ] **Step 1: Add constants to Constants.sol**

Add after the existing `KYC_LEVEL_3_THRESHOLD` line (line 58):

```solidity
    uint256 constant DEFAULT_MAX_ENDORSEMENTS = 20;
    uint256 constant DAMPING_FACTOR_SCALED = 850;   // 0.85 * 1000
    uint256 constant DAMPING_PRECISION = 1000;
```

- [ ] **Step 2: Add errors to Errors.sol**

Add after the existing `TransferFailed()` error (line 56):

```solidity
    error SelfEndorsement(bytes32 fingerprint);
    error AlreadyEndorsed(bytes32 from, bytes32 to);
    error NotEndorsed(bytes32 from, bytes32 to);
    error MaxEndorsementsReached(bytes32 fingerprint, uint256 max);
    error StaleEpoch(uint256 provided, uint256 current);
    error NotAgentOwner(bytes32 fingerprint, address caller);
```

- [ ] **Step 3: Add events to Events.sol**

Add after the existing `StakeWithdrawn` event (line 48):

```solidity
    event Endorsed(bytes32 indexed from, bytes32 indexed to);
    event EndorsementRevoked(bytes32 indexed from, bytes32 indexed to);
    event RankUpdated(bytes32 indexed fingerprint, uint256 newRank, uint256 indexed epoch);
    event MaxEndorsementsUpdated(uint256 oldMax, uint256 newMax);
```

- [ ] **Step 4: Verify build**

Run: `/Users/ibitcoinist/.foundry/bin/forge build --root packages/contracts 2>&1`
Expected: Compiles with no errors (warnings OK)

- [ ] **Step 5: Commit**

```bash
git add packages/contracts/src/utils/Constants.sol packages/contracts/src/utils/Errors.sol packages/contracts/src/utils/Events.sol
git commit -m "feat(agentrank): add constants, errors, and events for endorsement graph"
```

---

### Task 2: Create IAgentRank Interface

**Files:**
- Create: `packages/contracts/src/interfaces/IAgentRank.sol`

- [ ] **Step 1: Create the interface file**

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title IAgentRank
/// @notice Interface for the AgentRank system — PageRank-inspired trust scores via endorsement graph
interface IAgentRank {
    // --- Endorsement Management ---

    /// @notice Endorse another agent. Caller must own fromFingerprint NFT.
    /// @param fromFingerprint The endorser agent's fingerprint
    /// @param toFingerprint The endorsee agent's fingerprint
    function endorse(bytes32 fromFingerprint, bytes32 toFingerprint) external;

    /// @notice Revoke a previously given endorsement
    /// @param fromFingerprint The endorser agent's fingerprint
    /// @param toFingerprint The endorsee agent's fingerprint
    function revokeEndorsement(bytes32 fromFingerprint, bytes32 toFingerprint) external;

    // --- Read Endorsement Graph ---

    /// @notice Get all agents endorsed by a given agent (outgoing edges)
    /// @param fingerprint The endorser agent's fingerprint
    /// @return An array of endorsed agent fingerprints
    function getEndorsements(bytes32 fingerprint) external view returns (bytes32[] memory);

    /// @notice Get the number of incoming endorsements for an agent
    /// @param fingerprint The agent's fingerprint
    /// @return The count of agents endorsing this fingerprint
    function getIncomingEndorsementCount(bytes32 fingerprint) external view returns (uint256);

    /// @notice Check if one agent has endorsed another
    /// @param from The endorser's fingerprint
    /// @param to The endorsee's fingerprint
    /// @return True if from has endorsed to
    function hasEndorsed(bytes32 from, bytes32 to) external view returns (bool);

    // --- Rank Scores (Oracle-Committed) ---

    /// @notice Get the raw oracle-committed rank score (0-1000)
    /// @param fingerprint The agent's fingerprint
    /// @return The rank score
    function getRank(bytes32 fingerprint) external view returns (uint256);

    /// @notice Get the time-decayed rank score
    /// @param fingerprint The agent's fingerprint
    /// @return The decayed rank score
    function getDecayedRank(bytes32 fingerprint) external view returns (uint256);

    /// @notice Get the current rank epoch
    /// @return The current epoch number
    function getEpoch() external view returns (uint256);

    // --- Oracle Commit ---

    /// @notice Batch update rank scores. Oracle-only.
    /// @param fingerprints Array of agent fingerprints
    /// @param ranks Array of rank scores (0-1000)
    /// @param epoch The epoch number (must be > current epoch)
    function batchUpdateRanks(bytes32[] calldata fingerprints, uint256[] calldata ranks, uint256 epoch) external;

    // --- Governance ---

    /// @notice Update the maximum number of outgoing endorsements per agent
    /// @param newMax The new maximum
    function setMaxEndorsements(uint256 newMax) external;
}
```

- [ ] **Step 2: Verify build**

Run: `/Users/ibitcoinist/.foundry/bin/forge build --root packages/contracts 2>&1`
Expected: Compiles with no errors

- [ ] **Step 3: Commit**

```bash
git add packages/contracts/src/interfaces/IAgentRank.sol
git commit -m "feat(agentrank): add IAgentRank interface"
```

---

### Task 3: Create AgentRank Contract — Endorsement Logic

**Files:**
- Create: `packages/contracts/src/core/AgentRank.sol`

- [ ] **Step 1: Write the full AgentRank contract**

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {EnumerableSet} from "@openzeppelin/contracts/utils/structs/EnumerableSet.sol";
import {IERC721} from "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import {IAgentRank} from "../interfaces/IAgentRank.sol";
import {IAgentIdentity} from "../interfaces/IAgentIdentity.sol";
import {ReputationMath} from "../libraries/ReputationMath.sol";
import {Constants} from "../utils/Constants.sol";
import {Errors} from "../utils/Errors.sol";
import {Events} from "../utils/Events.sol";

/// @title AgentRank
/// @notice PageRank-inspired trust score via endorsement graph with oracle-committed ranks
contract AgentRank is IAgentRank, AccessControl {
    using EnumerableSet for EnumerableSet.Bytes32Set;

    IAgentIdentity public immutable agentIdentity;
    address public immutable agentRegistry;

    /// @notice Outgoing endorsements per agent
    mapping(bytes32 => EnumerableSet.Bytes32Set) private _endorsements;

    /// @notice Incoming endorsement count per agent
    mapping(bytes32 => uint256) public incomingEndorsementCount;

    /// @notice Oracle-committed rank scores (0-1000)
    mapping(bytes32 => uint256) public rankScores;

    /// @notice Current rank epoch
    uint256 public currentEpoch;

    /// @notice Timestamp of last oracle rank commit
    uint256 public lastRankTimestamp;

    /// @notice Maximum outgoing endorsements per agent
    uint256 public maxEndorsements;

    constructor(address _agentIdentity, address _agentRegistry) {
        if (_agentIdentity == address(0) || _agentRegistry == address(0)) {
            revert Errors.ZeroAddress();
        }

        agentIdentity = IAgentIdentity(_agentIdentity);
        agentRegistry = _agentRegistry;
        maxEndorsements = Constants.DEFAULT_MAX_ENDORSEMENTS;

        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
    }

    // --- Endorsement Management ---

    /// @inheritdoc IAgentRank
    function endorse(bytes32 fromFingerprint, bytes32 toFingerprint) external {
        if (fromFingerprint == toFingerprint) revert Errors.SelfEndorsement(fromFingerprint);

        _requireOwner(fromFingerprint);
        _requireActive(fromFingerprint);
        _requireActive(toFingerprint);

        if (_endorsements[fromFingerprint].contains(toFingerprint)) {
            revert Errors.AlreadyEndorsed(fromFingerprint, toFingerprint);
        }
        if (_endorsements[fromFingerprint].length() >= maxEndorsements) {
            revert Errors.MaxEndorsementsReached(fromFingerprint, maxEndorsements);
        }

        _endorsements[fromFingerprint].add(toFingerprint);
        incomingEndorsementCount[toFingerprint]++;

        emit Events.Endorsed(fromFingerprint, toFingerprint);
    }

    /// @inheritdoc IAgentRank
    function revokeEndorsement(bytes32 fromFingerprint, bytes32 toFingerprint) external {
        _requireOwner(fromFingerprint);

        if (!_endorsements[fromFingerprint].contains(toFingerprint)) {
            revert Errors.NotEndorsed(fromFingerprint, toFingerprint);
        }

        _endorsements[fromFingerprint].remove(toFingerprint);
        incomingEndorsementCount[toFingerprint]--;

        emit Events.EndorsementRevoked(fromFingerprint, toFingerprint);
    }

    // --- Read Endorsement Graph ---

    /// @inheritdoc IAgentRank
    function getEndorsements(bytes32 fingerprint) external view returns (bytes32[] memory) {
        return _endorsements[fingerprint].values();
    }

    /// @inheritdoc IAgentRank
    function getIncomingEndorsementCount(bytes32 fingerprint) external view returns (uint256) {
        return incomingEndorsementCount[fingerprint];
    }

    /// @inheritdoc IAgentRank
    function hasEndorsed(bytes32 from, bytes32 to) external view returns (bool) {
        return _endorsements[from].contains(to);
    }

    // --- Rank Scores ---

    /// @inheritdoc IAgentRank
    function getRank(bytes32 fingerprint) external view returns (uint256) {
        return rankScores[fingerprint];
    }

    /// @inheritdoc IAgentRank
    function getDecayedRank(bytes32 fingerprint) external view returns (uint256) {
        uint256 rawRank = rankScores[fingerprint];
        if (rawRank == 0 || lastRankTimestamp == 0) return 0;

        uint256 elapsed = block.timestamp - lastRankTimestamp;
        uint256 daysInactive = elapsed / 1 days;

        return ReputationMath.applyDecay(rawRank, daysInactive);
    }

    /// @inheritdoc IAgentRank
    function getEpoch() external view returns (uint256) {
        return currentEpoch;
    }

    // --- Oracle Commit ---

    /// @inheritdoc IAgentRank
    function batchUpdateRanks(bytes32[] calldata fingerprints, uint256[] calldata ranks, uint256 epoch)
        external
        onlyRole(Constants.ORACLE_ROLE)
    {
        if (epoch <= currentEpoch) revert Errors.StaleEpoch(epoch, currentEpoch);

        uint256 len = fingerprints.length;
        if (len != ranks.length) revert Errors.InvalidMetricId(0);

        for (uint256 i = 0; i < len;) {
            if (ranks[i] > Constants.MAX_SCORE) revert Errors.ScoreOutOfRange(ranks[i]);

            rankScores[fingerprints[i]] = ranks[i];
            emit Events.RankUpdated(fingerprints[i], ranks[i], epoch);

            unchecked { ++i; }
        }

        currentEpoch = epoch;
        lastRankTimestamp = block.timestamp;
    }

    // --- Governance ---

    /// @inheritdoc IAgentRank
    function setMaxEndorsements(uint256 newMax) external onlyRole(Constants.GOVERNANCE_ROLE) {
        uint256 oldMax = maxEndorsements;
        maxEndorsements = newMax;
        emit Events.MaxEndorsementsUpdated(oldMax, newMax);
    }

    // --- Internal ---

    function _requireOwner(bytes32 fingerprint) internal view {
        uint256 tokenId = uint256(fingerprint);
        try IERC721(agentRegistry).ownerOf(tokenId) returns (address owner) {
            if (owner != msg.sender) revert Errors.NotAgentOwner(fingerprint, msg.sender);
        } catch {
            revert Errors.AgentNotFound(fingerprint);
        }
    }

    function _requireActive(bytes32 fingerprint) internal view {
        if (!agentIdentity.agentExists(fingerprint)) revert Errors.AgentNotFound(fingerprint);
        (, IAgentIdentity.AgentData memory data) = agentIdentity.verifyFingerprint(fingerprint);
        if (data.state != Constants.STATE_ACTIVE) revert Errors.AgentNotActive(fingerprint);
    }
}
```

- [ ] **Step 2: Verify build**

Run: `/Users/ibitcoinist/.foundry/bin/forge build --root packages/contracts 2>&1`
Expected: Compiles with no errors

- [ ] **Step 3: Commit**

```bash
git add packages/contracts/src/core/AgentRank.sol
git commit -m "feat(agentrank): implement AgentRank contract with endorsement graph and oracle commit"
```

---

### Task 4: Update TestSetup to Deploy AgentRank

**Files:**
- Modify: `packages/contracts/test/helpers/TestSetup.sol`

- [ ] **Step 1: Add AgentRank import and state variable**

Add after the existing `AgentRegistry` import (line 9):

```solidity
import {AgentRank} from "../../src/core/AgentRank.sol";
```

Add after the existing `agentRegistry` state variable (line 19):

```solidity
    AgentRank public agentRank;
```

- [ ] **Step 2: Deploy AgentRank in setUp()**

Add after the `agentRegistry` deployment block (after line 51, after the constructor call):

```solidity
        // Deploy AgentRank
        agentRank = new AgentRank(address(agentIdentity), address(agentRegistry));
```

Add after the existing role grants (after `agentRegistry.grantRole(Constants.REGISTRAR_ROLE, deployer);` on line 74):

```solidity
        // Grant oracle role on AgentRank
        agentRank.grantRole(Constants.ORACLE_ROLE, oracle);
        // Grant governance role on AgentRank
        agentRank.grantRole(Constants.GOVERNANCE_ROLE, governance);
```

- [ ] **Step 3: Verify all existing tests still pass**

Run: `/Users/ibitcoinist/.foundry/bin/forge test --root packages/contracts 2>&1 | tail -5`
Expected: All 181 tests pass

- [ ] **Step 4: Commit**

```bash
git add packages/contracts/test/helpers/TestSetup.sol
git commit -m "test(agentrank): add AgentRank to shared test setup"
```

---

### Task 5: Endorsement Tests — Happy Path

**Files:**
- Create: `packages/contracts/test/unit/AgentRank.t.sol`

- [ ] **Step 1: Create the test file with endorsement happy-path tests**

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {TestSetup} from "../helpers/TestSetup.sol";
import {Constants} from "../../src/utils/Constants.sol";
import {Errors} from "../../src/utils/Errors.sol";
import {Events} from "../../src/utils/Events.sol";

contract AgentRankTest is TestSetup {
    bytes32 public aliceAgent;
    bytes32 public bobAgent;

    function setUp() public override {
        super.setUp();
        aliceAgent = _createDefaultAgent(alice);
        bobAgent = _createAgentWithSalt(bob, keccak256("bob-salt"));
    }

    // --- Endorsement Happy Path ---

    function test_endorse_createsEdge() public {
        vm.prank(alice);
        agentRank.endorse(aliceAgent, bobAgent);

        assertTrue(agentRank.hasEndorsed(aliceAgent, bobAgent));
        assertEq(agentRank.getIncomingEndorsementCount(bobAgent), 1);

        bytes32[] memory endorsements = agentRank.getEndorsements(aliceAgent);
        assertEq(endorsements.length, 1);
        assertEq(endorsements[0], bobAgent);
    }

    function test_endorse_emitsEvent() public {
        vm.expectEmit(true, true, false, false);
        emit Events.Endorsed(aliceAgent, bobAgent);

        vm.prank(alice);
        agentRank.endorse(aliceAgent, bobAgent);
    }

    function test_revokeEndorsement_removesEdge() public {
        vm.prank(alice);
        agentRank.endorse(aliceAgent, bobAgent);

        vm.prank(alice);
        agentRank.revokeEndorsement(aliceAgent, bobAgent);

        assertFalse(agentRank.hasEndorsed(aliceAgent, bobAgent));
        assertEq(agentRank.getIncomingEndorsementCount(bobAgent), 0);
        assertEq(agentRank.getEndorsements(aliceAgent).length, 0);
    }

    function test_revokeEndorsement_emitsEvent() public {
        vm.prank(alice);
        agentRank.endorse(aliceAgent, bobAgent);

        vm.expectEmit(true, true, false, false);
        emit Events.EndorsementRevoked(aliceAgent, bobAgent);

        vm.prank(alice);
        agentRank.revokeEndorsement(aliceAgent, bobAgent);
    }

    function test_endorse_afterRevoke_reEndorses() public {
        vm.prank(alice);
        agentRank.endorse(aliceAgent, bobAgent);

        vm.prank(alice);
        agentRank.revokeEndorsement(aliceAgent, bobAgent);

        vm.prank(alice);
        agentRank.endorse(aliceAgent, bobAgent);

        assertTrue(agentRank.hasEndorsed(aliceAgent, bobAgent));
        assertEq(agentRank.getIncomingEndorsementCount(bobAgent), 1);
    }

    function test_hasEndorsed_returnsFalseWhenNotEndorsed() public view {
        assertFalse(agentRank.hasEndorsed(aliceAgent, bobAgent));
    }

    function test_getIncomingEndorsementCount_multipleEndorsers() public {
        // Create a third agent
        address carol = makeAddr("carol");
        vm.deal(carol, 10 ether);
        bytes32 carolAgent = _createAgentWithSalt(carol, keccak256("carol-salt"));

        vm.prank(alice);
        agentRank.endorse(aliceAgent, bobAgent);

        vm.prank(carol);
        agentRank.endorse(carolAgent, bobAgent);

        assertEq(agentRank.getIncomingEndorsementCount(bobAgent), 2);
    }
}
```

- [ ] **Step 2: Run tests**

Run: `/Users/ibitcoinist/.foundry/bin/forge test --root packages/contracts --match-contract AgentRankTest -v 2>&1`
Expected: All 6 tests pass

- [ ] **Step 3: Commit**

```bash
git add packages/contracts/test/unit/AgentRank.t.sol
git commit -m "test(agentrank): endorsement happy-path tests"
```

---

### Task 6: Endorsement Tests — Reverts and Edge Cases

**Files:**
- Modify: `packages/contracts/test/unit/AgentRank.t.sol`

- [ ] **Step 1: Add revert and edge-case tests**

Append inside the `AgentRankTest` contract, after the last test:

```solidity
    // --- Endorsement Reverts ---

    function test_endorse_revertsOnSelfEndorsement() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Errors.SelfEndorsement.selector, aliceAgent));
        agentRank.endorse(aliceAgent, aliceAgent);
    }

    function test_endorse_revertsWhenNotOwner() public {
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(Errors.NotAgentOwner.selector, aliceAgent, bob));
        agentRank.endorse(aliceAgent, bobAgent);
    }

    function test_endorse_revertsOnDuplicate() public {
        vm.prank(alice);
        agentRank.endorse(aliceAgent, bobAgent);

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Errors.AlreadyEndorsed.selector, aliceAgent, bobAgent));
        agentRank.endorse(aliceAgent, bobAgent);
    }

    function test_endorse_revertsWhenMaxReached() public {
        // Create 20 agents and endorse them all
        for (uint256 i = 0; i < 20; i++) {
            address addr = makeAddr(string(abi.encodePacked("agent", i)));
            vm.deal(addr, 1 ether);
            bytes32 agent = _createAgentWithSalt(addr, keccak256(abi.encodePacked("salt", i)));

            vm.prank(alice);
            agentRank.endorse(aliceAgent, agent);
        }

        // 21st should fail
        address extra = makeAddr("extra");
        vm.deal(extra, 1 ether);
        bytes32 extraAgent = _createAgentWithSalt(extra, keccak256("extra-salt"));

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Errors.MaxEndorsementsReached.selector, aliceAgent, 20));
        agentRank.endorse(aliceAgent, extraAgent);
    }

    function test_endorse_revertsForNonExistentAgent() public {
        bytes32 fakeAgent = keccak256("does-not-exist");

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Errors.AgentNotFound.selector, aliceAgent));
        agentRank.endorse(aliceAgent, fakeAgent);
    }

    function test_endorse_revertsForInactiveAgent() public {
        // Suspend bob's agent
        vm.prank(guardian);
        agentLifecycle.suspendAgent(bobAgent, "test");

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Errors.AgentNotActive.selector, bobAgent));
        agentRank.endorse(aliceAgent, bobAgent);
    }

    function test_revokeEndorsement_revertsWhenNotEndorsed() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Errors.NotEndorsed.selector, aliceAgent, bobAgent));
        agentRank.revokeEndorsement(aliceAgent, bobAgent);
    }

    function test_revokeEndorsement_revertsWhenNotOwner() public {
        vm.prank(alice);
        agentRank.endorse(aliceAgent, bobAgent);

        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(Errors.NotAgentOwner.selector, aliceAgent, bob));
        agentRank.revokeEndorsement(aliceAgent, bobAgent);
    }
```

- [ ] **Step 2: Run tests**

Run: `/Users/ibitcoinist/.foundry/bin/forge test --root packages/contracts --match-contract AgentRankTest -v 2>&1`
Expected: All 14 tests pass (6 happy path + 8 reverts)

- [ ] **Step 3: Commit**

```bash
git add packages/contracts/test/unit/AgentRank.t.sol
git commit -m "test(agentrank): endorsement revert and edge-case tests"
```

---

### Task 7: Oracle Rank Commit Tests

**Files:**
- Modify: `packages/contracts/test/unit/AgentRank.t.sol`

- [ ] **Step 1: Add oracle commit tests**

Append inside the `AgentRankTest` contract:

```solidity
    // --- Oracle Rank Commit ---

    function test_batchUpdateRanks_setsScores() public {
        bytes32[] memory fps = new bytes32[](2);
        fps[0] = aliceAgent;
        fps[1] = bobAgent;

        uint256[] memory ranks = new uint256[](2);
        ranks[0] = 750;
        ranks[1] = 420;

        vm.prank(oracle);
        agentRank.batchUpdateRanks(fps, ranks, 1);

        assertEq(agentRank.getRank(aliceAgent), 750);
        assertEq(agentRank.getRank(bobAgent), 420);
        assertEq(agentRank.getEpoch(), 1);
    }

    function test_batchUpdateRanks_emitsEvents() public {
        bytes32[] memory fps = new bytes32[](1);
        fps[0] = aliceAgent;

        uint256[] memory ranks = new uint256[](1);
        ranks[0] = 500;

        vm.expectEmit(true, false, true, true);
        emit Events.RankUpdated(aliceAgent, 500, 1);

        vm.prank(oracle);
        agentRank.batchUpdateRanks(fps, ranks, 1);
    }

    function test_batchUpdateRanks_revertsOnStaleEpoch() public {
        bytes32[] memory fps = new bytes32[](1);
        fps[0] = aliceAgent;
        uint256[] memory ranks = new uint256[](1);
        ranks[0] = 500;

        vm.prank(oracle);
        agentRank.batchUpdateRanks(fps, ranks, 1);

        // Same epoch should revert
        vm.prank(oracle);
        vm.expectRevert(abi.encodeWithSelector(Errors.StaleEpoch.selector, 1, 1));
        agentRank.batchUpdateRanks(fps, ranks, 1);
    }

    function test_batchUpdateRanks_revertsOnScoreOutOfRange() public {
        bytes32[] memory fps = new bytes32[](1);
        fps[0] = aliceAgent;
        uint256[] memory ranks = new uint256[](1);
        ranks[0] = 1001;

        vm.prank(oracle);
        vm.expectRevert(abi.encodeWithSelector(Errors.ScoreOutOfRange.selector, 1001));
        agentRank.batchUpdateRanks(fps, ranks, 1);
    }

    function test_batchUpdateRanks_revertsForNonOracle() public {
        bytes32[] memory fps = new bytes32[](1);
        fps[0] = aliceAgent;
        uint256[] memory ranks = new uint256[](1);
        ranks[0] = 500;

        vm.prank(alice);
        vm.expectRevert();
        agentRank.batchUpdateRanks(fps, ranks, 1);
    }

    function test_batchUpdateRanks_overwritesPreviousScores() public {
        bytes32[] memory fps = new bytes32[](1);
        fps[0] = aliceAgent;
        uint256[] memory ranks = new uint256[](1);
        ranks[0] = 500;

        vm.prank(oracle);
        agentRank.batchUpdateRanks(fps, ranks, 1);
        assertEq(agentRank.getRank(aliceAgent), 500);

        ranks[0] = 800;
        vm.prank(oracle);
        agentRank.batchUpdateRanks(fps, ranks, 2);
        assertEq(agentRank.getRank(aliceAgent), 800);
        assertEq(agentRank.getEpoch(), 2);
    }
```

- [ ] **Step 2: Run tests**

Run: `/Users/ibitcoinist/.foundry/bin/forge test --root packages/contracts --match-contract AgentRankTest -v 2>&1`
Expected: All 20 tests pass

- [ ] **Step 3: Commit**

```bash
git add packages/contracts/test/unit/AgentRank.t.sol
git commit -m "test(agentrank): oracle rank commit tests"
```

---

### Task 8: Decayed Rank and Governance Tests

**Files:**
- Modify: `packages/contracts/test/unit/AgentRank.t.sol`

- [ ] **Step 1: Add decayed rank and governance tests**

Append inside the `AgentRankTest` contract:

```solidity
    // --- Decayed Rank ---

    function test_getDecayedRank_returnsFullRankIfRecent() public {
        bytes32[] memory fps = new bytes32[](1);
        fps[0] = aliceAgent;
        uint256[] memory ranks = new uint256[](1);
        ranks[0] = 1000;

        vm.prank(oracle);
        agentRank.batchUpdateRanks(fps, ranks, 1);

        // Same block — no decay
        assertEq(agentRank.getDecayedRank(aliceAgent), 1000);
    }

    function test_getDecayedRank_decaysOver30Days() public {
        bytes32[] memory fps = new bytes32[](1);
        fps[0] = aliceAgent;
        uint256[] memory ranks = new uint256[](1);
        ranks[0] = 1000;

        vm.prank(oracle);
        agentRank.batchUpdateRanks(fps, ranks, 1);

        // Warp 30 days
        vm.warp(block.timestamp + 30 days);

        uint256 decayed = agentRank.getDecayedRank(aliceAgent);
        // After 30 days with lambda=0.01: e^(-0.3) ≈ 0.7408, so ~740
        assertGt(decayed, 700);
        assertLt(decayed, 780);
    }

    function test_getDecayedRank_decaysHeavilyOver180Days() public {
        bytes32[] memory fps = new bytes32[](1);
        fps[0] = aliceAgent;
        uint256[] memory ranks = new uint256[](1);
        ranks[0] = 1000;

        vm.prank(oracle);
        agentRank.batchUpdateRanks(fps, ranks, 1);

        // Warp 180 days
        vm.warp(block.timestamp + 180 days);

        uint256 decayed = agentRank.getDecayedRank(aliceAgent);
        // After 180 days: e^(-1.8) ≈ 0.1653, so ~165
        assertGt(decayed, 130);
        assertLt(decayed, 200);
    }

    function test_getDecayedRank_returnsZeroForUnrankedAgent() public view {
        assertEq(agentRank.getDecayedRank(aliceAgent), 0);
    }

    // --- Governance ---

    function test_setMaxEndorsements_updatesLimit() public {
        vm.prank(governance);
        agentRank.setMaxEndorsements(50);

        assertEq(agentRank.maxEndorsements(), 50);
    }

    function test_setMaxEndorsements_emitsEvent() public {
        vm.expectEmit(false, false, false, true);
        emit Events.MaxEndorsementsUpdated(20, 50);

        vm.prank(governance);
        agentRank.setMaxEndorsements(50);
    }

    function test_setMaxEndorsements_revertsForNonGovernance() public {
        vm.prank(alice);
        vm.expectRevert();
        agentRank.setMaxEndorsements(50);
    }
```

- [ ] **Step 2: Run all tests**

Run: `/Users/ibitcoinist/.foundry/bin/forge test --root packages/contracts -v 2>&1 | tail -10`
Expected: All tests pass (181 existing + 27 new AgentRank = 208 total)

- [ ] **Step 3: Commit**

```bash
git add packages/contracts/test/unit/AgentRank.t.sol
git commit -m "test(agentrank): decayed rank and governance tests — 27 total AgentRank tests"
```

---

## Self-Review

**Spec coverage check:**
- Section 1 (Endorsement mechanics): Tasks 3, 5, 6 — endorse, revoke, max cap, auth, active-only ✅
- Section 2 (PageRank computation): Task 3 `batchUpdateRanks`, Task 7 tests — epoch monotonicity, score capping ✅
- Section 3 (Interface): Task 2 — all 11 functions defined ✅
- Section 4 (Read functions + decay): Task 3 `getDecayedRank` using `ReputationMath.applyDecay`, Task 8 tests ✅
- Section 5 (Testing): All test categories covered across Tasks 5-8 ✅
- Events: `Endorsed`, `EndorsementRevoked`, `RankUpdated`, `MaxEndorsementsUpdated` — all 4 in Task 1, tested ✅
- Errors: All 6 errors in Task 1, tested in Task 6 ✅
- Constants: 3 constants in Task 1 ✅
- Roles: `ORACLE_ROLE` for batchUpdateRanks, `GOVERNANCE_ROLE` for setMaxEndorsements, NFT ownership for endorse/revoke ✅

**Placeholder scan:** No TBDs, TODOs, or vague instructions. All code is complete.

**Type consistency:** `bytes32 fingerprint` consistent throughout. `uint256 epoch` matches interface and implementation. `uint256 maxEndorsements` matches constant `DEFAULT_MAX_ENDORSEMENTS`. `EnumerableSet.Bytes32Set` for outgoing endorsements matches `getEndorsements() returns (bytes32[] memory)`.
