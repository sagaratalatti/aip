# AIP DAO Governance Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add DAO governance to AIP via an ERC-20 governance token (`$AIP`), an OpenZeppelin Governor for protocol parameter changes, and a DisputeCouncil for fast dispute resolution by elected, reputation-qualified agent operators.

**Architecture:** Two independent governance contracts — `AIPGovernor` (standard OZ Governor + TimelockController for `GOVERNANCE_ROLE` operations) and `DisputeCouncil` (7-member elected body for `GUARDIAN_ROLE` dispute resolution). A new `AIPToken` (ERC20Votes) provides voting power. All governance integrates via existing role-based access control — no changes to existing contract logic.

**Tech Stack:** Solidity 0.8.24, OpenZeppelin v5 (Governor, ERC20Votes, TimelockController, AccessControl), Foundry (forge test)

**Spec:** `docs/superpowers/specs/2026-04-15-dao-governance-design.md`

---

## File Structure

### New Files

| File | Responsibility |
|---|---|
| `packages/contracts/src/core/AIPToken.sol` | ERC-20 governance token with voting delegation and permit |
| `packages/contracts/src/governance/AIPGovernor.sol` | OZ Governor for protocol parameter proposals |
| `packages/contracts/src/governance/DisputeCouncil.sol` | 7-member elected council for dispute resolution |
| `packages/contracts/src/interfaces/IAIPToken.sol` | Token interface |
| `packages/contracts/src/interfaces/IDisputeCouncil.sol` | Dispute council interface |
| `packages/contracts/test/unit/AIPToken.t.sol` | Token unit tests |
| `packages/contracts/test/unit/AIPGovernor.t.sol` | Governor unit tests |
| `packages/contracts/test/unit/DisputeCouncil.t.sol` | Dispute council unit tests |
| `packages/contracts/test/integration/GovernanceIntegration.t.sol` | End-to-end governance flows |
| `packages/contracts/script/DeployGovernance.s.sol` | Governance deployment script |

### Modified Files

| File | Change |
|---|---|
| `packages/contracts/src/utils/Constants.sol` | Add `COUNCIL_ROLE`, dispute council constants |
| `packages/contracts/src/utils/Errors.sol` | Add dispute council errors |
| `packages/contracts/src/utils/Events.sol` | Add dispute council and governance events |

---

### Task 1: Add Governance Constants, Errors, and Events

**Files:**
- Modify: `packages/contracts/src/utils/Constants.sol:19-25`
- Modify: `packages/contracts/src/utils/Errors.sol:4-28`
- Modify: `packages/contracts/src/utils/Events.sol:4-22`

- [ ] **Step 1: Add constants to Constants.sol**

Add after line 23 (`GUARDIAN_ROLE`), before `DEFAULT_MAX_AGENTS_PER_MACHINE`:

```solidity
    bytes32 constant COUNCIL_ROLE = keccak256("COUNCIL_ROLE");

    uint256 constant COUNCIL_SIZE = 7;
    uint256 constant COUNCIL_QUORUM = 4;
    uint256 constant COUNCIL_VOTE_WINDOW = 48 hours;
    uint256 constant COUNCIL_TERM_LENGTH = 180 days;
    uint256 constant EMERGENCY_RATIFY_WINDOW = 24 hours;
    uint256 constant COUNCIL_MAX_MISSED_DISPUTES = 3;
    uint256 constant DISPUTE_BOND = 100e18;
    uint256 constant MIN_COUNCIL_REPUTATION = 500;

    uint256 constant GOVERNOR_VOTING_DELAY = 7200;
    uint256 constant GOVERNOR_VOTING_PERIOD = 36000;
    uint256 constant GOVERNOR_PROPOSAL_THRESHOLD = 10_000e18;
    uint256 constant GOVERNOR_QUORUM_PERCENT = 4;
    uint256 constant TIMELOCK_MIN_DELAY = 48 hours;
```

- [ ] **Step 2: Add errors to Errors.sol**

Add after `MaxAgentsPerMachineExceeded` (line 27):

```solidity
    error NotCouncilMember(address caller);
    error CouncilFull();
    error CouncilTermExpired(address member);
    error InsufficientReputation(address candidate, uint256 score, uint256 required);
    error DisputeNotFound(uint256 disputeId);
    error DisputeAlreadyResolved(uint256 disputeId);
    error DisputeVotingClosed(uint256 disputeId);
    error DisputeVotingOpen(uint256 disputeId);
    error AlreadyVoted(uint256 disputeId, address member);
    error InsufficientBond(uint256 sent, uint256 required);
    error EmergencyNotRatified(uint256 disputeId);
    error EmergencyWindowExpired(uint256 disputeId);
    error NotDisputeSubject(uint256 disputeId, address caller);
    error CouncilSeatOccupied(address member);
    error CouncilMemberNotFound(address member);
    error AppealNotEligible(uint256 disputeId);
```

- [ ] **Step 3: Add events to Events.sol**

Add after `MachineSuspendCascade` (line 21):

```solidity
    event CouncilMemberElected(address indexed member, bytes32 indexed agentFingerprint, uint256 termEnd);
    event CouncilMemberRemoved(address indexed member, string reason);
    event DisputeOpened(
        uint256 indexed disputeId, address indexed opener, bytes32 subject, uint8 disputeType, uint256 bond
    );
    event CouncilVoteCast(uint256 indexed disputeId, address indexed member, bool support);
    event CouncilDisputeResolved(uint256 indexed disputeId, bool approved);
    event DisputeAppealed(uint256 indexed disputeId);
    event EmergencySuspension(uint256 indexed disputeId, bytes32 indexed fingerprint, address initiator);
    event EmergencyRatified(uint256 indexed disputeId);
    event EmergencyReverted(uint256 indexed disputeId);
    event DisputeBondRefunded(uint256 indexed disputeId, address indexed to, uint256 amount);
    event DisputeBondForfeited(uint256 indexed disputeId, uint256 amount);
```

- [ ] **Step 4: Verify compilation**

Run: `cd packages/contracts && ~/.foundry/bin/forge build`
Expected: Compilation successful (no contracts reference the new constants/errors/events yet, so no breakage)

- [ ] **Step 5: Commit**

```bash
git add packages/contracts/src/utils/Constants.sol packages/contracts/src/utils/Errors.sol packages/contracts/src/utils/Events.sol
git commit -m "feat(contracts): add governance constants, errors, and events"
```

---

### Task 2: AIPToken Contract

**Files:**
- Create: `packages/contracts/src/interfaces/IAIPToken.sol`
- Create: `packages/contracts/src/core/AIPToken.sol`
- Create: `packages/contracts/test/unit/AIPToken.t.sol`

- [ ] **Step 1: Create IAIPToken interface**

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IVotes} from "@openzeppelin/contracts/governance/utils/IVotes.sol";

/// @title IAIPToken
/// @notice Interface for the AIP governance token
interface IAIPToken is IERC20, IVotes {
    /// @notice Returns the maximum supply cap
    /// @return The max supply in wei
    function MAX_SUPPLY() external view returns (uint256);
}
```

- [ ] **Step 2: Create AIPToken contract**

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ERC20Permit} from "@openzeppelin/contracts/token/ERC20/extensions/ERC20Permit.sol";
import {ERC20Votes} from "@openzeppelin/contracts/token/ERC20/extensions/ERC20Votes.sol";
import {Nonces} from "@openzeppelin/contracts/utils/Nonces.sol";

/// @title AIPToken
/// @notice ERC-20 governance token for AIP protocol governance
/// @dev Fixed supply, no mint after deployment. Uses ERC20Votes for on-chain voting power.
contract AIPToken is ERC20, ERC20Permit, ERC20Votes {
    uint256 public constant MAX_SUPPLY = 100_000_000e18;

    /// @param initialHolder Address that receives the full initial supply
    constructor(address initialHolder) ERC20("AIP Token", "AIP") ERC20Permit("AIP Token") {
        _mint(initialHolder, MAX_SUPPLY);
    }

    // --- Required overrides for ERC20 + ERC20Votes ---

    function _update(address from, address to, uint256 value) internal override(ERC20, ERC20Votes) {
        super._update(from, to, value);
    }

    function nonces(address owner) public view override(ERC20Permit, Nonces) returns (uint256) {
        return super.nonces(owner);
    }
}
```

- [ ] **Step 3: Write AIPToken tests**

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {AIPToken} from "../../src/core/AIPToken.sol";

contract AIPTokenTest is Test {
    AIPToken public token;

    address public treasury = makeAddr("treasury");
    address public alice = makeAddr("alice");
    address public bob = makeAddr("bob");

    function setUp() public {
        token = new AIPToken(treasury);
    }

    // ──────────────────────────────────────────────
    // Constructor Tests
    // ──────────────────────────────────────────────

    function test_constructor_mintsFullSupplyToHolder() public view {
        assertEq(token.totalSupply(), token.MAX_SUPPLY());
        assertEq(token.balanceOf(treasury), token.MAX_SUPPLY());
    }

    function test_constructor_setsNameAndSymbol() public view {
        assertEq(token.name(), "AIP Token");
        assertEq(token.symbol(), "AIP");
    }

    function test_constructor_maxSupplyIs100Million() public view {
        assertEq(token.MAX_SUPPLY(), 100_000_000e18);
    }

    // ──────────────────────────────────────────────
    // Transfer Tests
    // ──────────────────────────────────────────────

    function test_transfer_works() public {
        vm.prank(treasury);
        token.transfer(alice, 1000e18);
        assertEq(token.balanceOf(alice), 1000e18);
    }

    // ──────────────────────────────────────────────
    // Delegation Tests
    // ──────────────────────────────────────────────

    function test_delegate_activatesVotingPower() public {
        vm.prank(treasury);
        token.transfer(alice, 1000e18);

        assertEq(token.getVotes(alice), 0);

        vm.prank(alice);
        token.delegate(alice);

        assertEq(token.getVotes(alice), 1000e18);
    }

    function test_delegate_toAnotherAddress() public {
        vm.prank(treasury);
        token.transfer(alice, 1000e18);

        vm.prank(alice);
        token.delegate(bob);

        assertEq(token.getVotes(alice), 0);
        assertEq(token.getVotes(bob), 1000e18);
    }

    function test_delegate_checkpointsWork() public {
        vm.prank(treasury);
        token.transfer(alice, 1000e18);

        vm.prank(alice);
        token.delegate(alice);

        uint256 blockBefore = block.number;
        vm.roll(block.number + 1);

        vm.prank(treasury);
        token.transfer(alice, 500e18);

        assertEq(token.getPastVotes(alice, blockBefore), 1000e18);
        assertEq(token.getVotes(alice), 1500e18);
    }

    // ──────────────────────────────────────────────
    // No Mint After Deploy Tests
    // ──────────────────────────────────────────────

    function test_noMintFunction() public view {
        // AIPToken has no public mint — total supply is fixed at construction
        assertEq(token.totalSupply(), token.MAX_SUPPLY());
    }

    // ──────────────────────────────────────────────
    // Permit Tests
    // ──────────────────────────────────────────────

    function test_permit_allowsGaslessDelegation() public {
        uint256 aliceKey = 0xa11ce;
        address aliceAddr = vm.addr(aliceKey);

        vm.prank(treasury);
        token.transfer(aliceAddr, 1000e18);

        uint256 nonce = token.nonces(aliceAddr);
        uint256 deadline = block.timestamp + 1 hours;
        uint256 amount = 1000e18;

        bytes32 permitHash = keccak256(
            abi.encodePacked(
                "\x19\x01",
                token.DOMAIN_SEPARATOR(),
                keccak256(
                    abi.encode(
                        keccak256("Permit(address owner,address spender,uint256 value,uint256 nonce,uint256 deadline)"),
                        aliceAddr,
                        bob,
                        amount,
                        nonce,
                        deadline
                    )
                )
            )
        );

        (uint8 v, bytes32 r, bytes32 s) = vm.sign(aliceKey, permitHash);
        token.permit(aliceAddr, bob, amount, deadline, v, r, s);

        assertEq(token.allowance(aliceAddr, bob), amount);
    }
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd packages/contracts && ~/.foundry/bin/forge test --match-contract AIPTokenTest -v`
Expected: All tests PASS

- [ ] **Step 5: Commit**

```bash
git add packages/contracts/src/interfaces/IAIPToken.sol packages/contracts/src/core/AIPToken.sol packages/contracts/test/unit/AIPToken.t.sol
git commit -m "feat(contracts): add AIPToken ERC-20 governance token"
```

---

### Task 3: AIPGovernor Contract

**Files:**
- Create: `packages/contracts/src/governance/AIPGovernor.sol`
- Create: `packages/contracts/test/unit/AIPGovernor.t.sol`

- [ ] **Step 1: Create the governance directory**

```bash
mkdir -p packages/contracts/src/governance
```

- [ ] **Step 2: Create AIPGovernor contract**

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Governor} from "@openzeppelin/contracts/governance/Governor.sol";
import {GovernorSettings} from "@openzeppelin/contracts/governance/extensions/GovernorSettings.sol";
import {GovernorCountingSimple} from "@openzeppelin/contracts/governance/extensions/GovernorCountingSimple.sol";
import {GovernorVotes} from "@openzeppelin/contracts/governance/extensions/GovernorVotes.sol";
import {GovernorVotesQuorumFraction} from "@openzeppelin/contracts/governance/extensions/GovernorVotesQuorumFraction.sol";
import {GovernorTimelockControl} from "@openzeppelin/contracts/governance/extensions/GovernorTimelockControl.sol";
import {TimelockController} from "@openzeppelin/contracts/governance/TimelockController.sol";
import {IVotes} from "@openzeppelin/contracts/governance/utils/IVotes.sol";
import {Constants} from "../utils/Constants.sol";

/// @title AIPGovernor
/// @notice OpenZeppelin Governor for AIP protocol parameter governance
/// @dev Proposals execute through a TimelockController which holds GOVERNANCE_ROLE on AIP contracts
contract AIPGovernor is
    Governor,
    GovernorSettings,
    GovernorCountingSimple,
    GovernorVotes,
    GovernorVotesQuorumFraction,
    GovernorTimelockControl
{
    constructor(
        IVotes _token,
        TimelockController _timelock
    )
        Governor("AIP Governor")
        GovernorSettings(
            Constants.GOVERNOR_VOTING_DELAY,
            Constants.GOVERNOR_VOTING_PERIOD,
            Constants.GOVERNOR_PROPOSAL_THRESHOLD
        )
        GovernorVotes(_token)
        GovernorVotesQuorumFraction(Constants.GOVERNOR_QUORUM_PERCENT)
        GovernorTimelockControl(_timelock)
    {}

    // --- Required overrides ---

    function votingDelay() public view override(Governor, GovernorSettings) returns (uint256) {
        return super.votingDelay();
    }

    function votingPeriod() public view override(Governor, GovernorSettings) returns (uint256) {
        return super.votingPeriod();
    }

    function quorum(uint256 blockNumber)
        public
        view
        override(Governor, GovernorVotesQuorumFraction)
        returns (uint256)
    {
        return super.quorum(blockNumber);
    }

    function state(uint256 proposalId)
        public
        view
        override(Governor, GovernorTimelockControl)
        returns (ProposalState)
    {
        return super.state(proposalId);
    }

    function proposalNeedsQueuing(uint256 proposalId)
        public
        view
        override(Governor, GovernorTimelockControl)
        returns (bool)
    {
        return super.proposalNeedsQueuing(proposalId);
    }

    function proposalThreshold() public view override(Governor, GovernorSettings) returns (uint256) {
        return super.proposalThreshold();
    }

    function _queueOperations(
        uint256 proposalId,
        address[] memory targets,
        uint256[] memory values,
        bytes[] memory calldatas,
        bytes32 descriptionHash
    ) internal override(Governor, GovernorTimelockControl) returns (uint48) {
        return super._queueOperations(proposalId, targets, values, calldatas, descriptionHash);
    }

    function _executeOperations(
        uint256 proposalId,
        address[] memory targets,
        uint256[] memory values,
        bytes[] memory calldatas,
        bytes32 descriptionHash
    ) internal override(Governor, GovernorTimelockControl) {
        super._executeOperations(proposalId, targets, values, calldatas, descriptionHash);
    }

    function _cancel(
        address[] memory targets,
        uint256[] memory values,
        bytes[] memory calldatas,
        bytes32 descriptionHash
    ) internal override(Governor, GovernorTimelockControl) returns (uint256) {
        return super._cancel(targets, values, calldatas, descriptionHash);
    }

    function _executor() internal view override(Governor, GovernorTimelockControl) returns (address) {
        return super._executor();
    }
}
```

- [ ] **Step 3: Write AIPGovernor tests**

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {AIPToken} from "../../src/core/AIPToken.sol";
import {AIPGovernor} from "../../src/governance/AIPGovernor.sol";
import {TimelockController} from "@openzeppelin/contracts/governance/TimelockController.sol";
import {IGovernor} from "@openzeppelin/contracts/governance/IGovernor.sol";
import {Constants} from "../../src/utils/Constants.sol";

contract AIPGovernorTest is Test {
    AIPToken public token;
    AIPGovernor public governor;
    TimelockController public timelock;

    address public deployer = address(this);
    address public proposer = makeAddr("proposer");
    address public voter1 = makeAddr("voter1");
    address public voter2 = makeAddr("voter2");
    address public voter3 = makeAddr("voter3");

    // A simple target for proposals — just stores a value
    MockTarget public target;

    function setUp() public {
        token = new AIPToken(deployer);

        // Deploy timelock: min delay, proposers, executors
        address[] memory proposers = new address[](0);
        address[] memory executors = new address[](0);
        timelock = new TimelockController(
            Constants.TIMELOCK_MIN_DELAY,
            proposers,
            executors,
            deployer
        );

        governor = new AIPGovernor(token, timelock);

        // Grant governor the PROPOSER_ROLE and EXECUTOR_ROLE on timelock
        timelock.grantRole(timelock.PROPOSER_ROLE(), address(governor));
        timelock.grantRole(timelock.EXECUTOR_ROLE(), address(governor));
        timelock.grantRole(timelock.CANCELLER_ROLE(), address(governor));

        // Deploy mock target owned by timelock
        target = new MockTarget();
        target.transferOwnership(address(timelock));

        // Distribute tokens and self-delegate
        token.transfer(proposer, 50_000e18);
        token.transfer(voter1, 4_000_000e18);
        token.transfer(voter2, 3_000_000e18);
        token.transfer(voter3, 1_000_000e18);

        vm.prank(proposer);
        token.delegate(proposer);
        vm.prank(voter1);
        token.delegate(voter1);
        vm.prank(voter2);
        token.delegate(voter2);
        vm.prank(voter3);
        token.delegate(voter3);

        // Advance 1 block so delegation checkpoints are recorded
        vm.roll(block.number + 1);
    }

    // ──────────────────────────────────────────────
    // Configuration Tests
    // ──────────────────────────────────────────────

    function test_config_votingDelay() public view {
        assertEq(governor.votingDelay(), Constants.GOVERNOR_VOTING_DELAY);
    }

    function test_config_votingPeriod() public view {
        assertEq(governor.votingPeriod(), Constants.GOVERNOR_VOTING_PERIOD);
    }

    function test_config_proposalThreshold() public view {
        assertEq(governor.proposalThreshold(), Constants.GOVERNOR_PROPOSAL_THRESHOLD);
    }

    function test_config_quorum() public view {
        uint256 expectedQuorum = (token.totalSupply() * Constants.GOVERNOR_QUORUM_PERCENT) / 100;
        assertEq(governor.quorum(block.number - 1), expectedQuorum);
    }

    function test_config_name() public view {
        assertEq(governor.name(), "AIP Governor");
    }

    // ──────────────────────────────────────────────
    // Proposal Lifecycle Tests
    // ──────────────────────────────────────────────

    function test_propose_succeeds() public {
        (address[] memory targets, uint256[] memory values, bytes[] memory calldatas) = _buildProposal(42);

        vm.prank(proposer);
        uint256 proposalId = governor.propose(targets, values, calldatas, "Set value to 42");

        assertEq(uint256(governor.state(proposalId)), uint256(IGovernor.ProposalState.Pending));
    }

    function test_propose_failsBelowThreshold() public {
        address tooSmall = makeAddr("tooSmall");
        token.transfer(tooSmall, 1000e18);
        vm.prank(tooSmall);
        token.delegate(tooSmall);
        vm.roll(block.number + 1);

        (address[] memory targets, uint256[] memory values, bytes[] memory calldatas) = _buildProposal(42);

        vm.prank(tooSmall);
        vm.expectRevert();
        governor.propose(targets, values, calldatas, "Should fail");
    }

    function test_fullLifecycle_propose_vote_queue_execute() public {
        (address[] memory targets, uint256[] memory values, bytes[] memory calldatas) = _buildProposal(42);

        // Propose
        vm.prank(proposer);
        uint256 proposalId = governor.propose(targets, values, calldatas, "Set value to 42");

        // Advance past voting delay
        vm.roll(block.number + governor.votingDelay() + 1);
        assertEq(uint256(governor.state(proposalId)), uint256(IGovernor.ProposalState.Active));

        // Vote (voter1 + voter2 have > 4% quorum)
        vm.prank(voter1);
        governor.castVote(proposalId, 1); // For
        vm.prank(voter2);
        governor.castVote(proposalId, 1); // For

        // Advance past voting period
        vm.roll(block.number + governor.votingPeriod() + 1);
        assertEq(uint256(governor.state(proposalId)), uint256(IGovernor.ProposalState.Succeeded));

        // Queue
        governor.queue(targets, values, calldatas, keccak256("Set value to 42"));
        assertEq(uint256(governor.state(proposalId)), uint256(IGovernor.ProposalState.Queued));

        // Advance past timelock delay
        vm.warp(block.timestamp + Constants.TIMELOCK_MIN_DELAY + 1);

        // Execute
        governor.execute(targets, values, calldatas, keccak256("Set value to 42"));
        assertEq(uint256(governor.state(proposalId)), uint256(IGovernor.ProposalState.Executed));

        // Verify target was called
        assertEq(target.value(), 42);
    }

    function test_vote_failsBeforeVotingDelay() public {
        (address[] memory targets, uint256[] memory values, bytes[] memory calldatas) = _buildProposal(42);

        vm.prank(proposer);
        uint256 proposalId = governor.propose(targets, values, calldatas, "Set value to 42");

        vm.prank(voter1);
        vm.expectRevert();
        governor.castVote(proposalId, 1);
    }

    function test_proposal_failsWithoutQuorum() public {
        (address[] memory targets, uint256[] memory values, bytes[] memory calldatas) = _buildProposal(42);

        vm.prank(proposer);
        uint256 proposalId = governor.propose(targets, values, calldatas, "Set value to 42");

        vm.roll(block.number + governor.votingDelay() + 1);

        // Only voter3 votes (1M tokens < 4M quorum)
        vm.prank(voter3);
        governor.castVote(proposalId, 1);

        vm.roll(block.number + governor.votingPeriod() + 1);
        assertEq(uint256(governor.state(proposalId)), uint256(IGovernor.ProposalState.Defeated));
    }

    function test_proposal_failsWithMajorityAgainst() public {
        (address[] memory targets, uint256[] memory values, bytes[] memory calldatas) = _buildProposal(42);

        vm.prank(proposer);
        uint256 proposalId = governor.propose(targets, values, calldatas, "Set value to 42");

        vm.roll(block.number + governor.votingDelay() + 1);

        // voter1 votes against, voter2 votes for
        vm.prank(voter1);
        governor.castVote(proposalId, 0); // Against
        vm.prank(voter2);
        governor.castVote(proposalId, 1); // For

        vm.roll(block.number + governor.votingPeriod() + 1);
        assertEq(uint256(governor.state(proposalId)), uint256(IGovernor.ProposalState.Defeated));
    }

    function test_execute_failsBeforeTimelockDelay() public {
        (address[] memory targets, uint256[] memory values, bytes[] memory calldatas) = _buildProposal(42);

        vm.prank(proposer);
        uint256 proposalId = governor.propose(targets, values, calldatas, "Set value to 42");

        vm.roll(block.number + governor.votingDelay() + 1);
        vm.prank(voter1);
        governor.castVote(proposalId, 1);
        vm.prank(voter2);
        governor.castVote(proposalId, 1);

        vm.roll(block.number + governor.votingPeriod() + 1);
        governor.queue(targets, values, calldatas, keccak256("Set value to 42"));

        // Try execute immediately — should fail
        vm.expectRevert();
        governor.execute(targets, values, calldatas, keccak256("Set value to 42"));
    }

    // ──────────────────────────────────────────────
    // Helpers
    // ──────────────────────────────────────────────

    function _buildProposal(uint256 newValue)
        internal
        view
        returns (address[] memory targets, uint256[] memory values, bytes[] memory calldatas)
    {
        targets = new address[](1);
        targets[0] = address(target);

        values = new uint256[](1);
        values[0] = 0;

        calldatas = new bytes[](1);
        calldatas[0] = abi.encodeWithSelector(MockTarget.setValue.selector, newValue);
    }
}

/// @dev Simple mock contract owned by timelock, used as a proposal target
contract MockTarget {
    uint256 public value;
    address public owner;

    constructor() {
        owner = msg.sender;
    }

    function setValue(uint256 _value) external {
        require(msg.sender == owner, "Not owner");
        value = _value;
    }

    function transferOwnership(address newOwner) external {
        require(msg.sender == owner, "Not owner");
        owner = newOwner;
    }
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd packages/contracts && ~/.foundry/bin/forge test --match-contract AIPGovernorTest -v`
Expected: All tests PASS

- [ ] **Step 5: Commit**

```bash
git add packages/contracts/src/governance/AIPGovernor.sol packages/contracts/test/unit/AIPGovernor.t.sol
git commit -m "feat(contracts): add AIPGovernor with OZ Governor + TimelockController"
```

---

### Task 4: DisputeCouncil Interface

**Files:**
- Create: `packages/contracts/src/interfaces/IDisputeCouncil.sol`

- [ ] **Step 1: Create IDisputeCouncil interface**

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title IDisputeCouncil
/// @notice Interface for the AIP Dispute Resolution Council
interface IDisputeCouncil {
    enum DisputeType {
        AgentSuspension,
        MachineBan
    }

    enum DisputeStatus {
        Open,
        Approved,
        Rejected,
        Appealed
    }

    struct Dispute {
        uint256 id;
        address opener;
        bytes32 subject;
        DisputeType disputeType;
        DisputeStatus status;
        uint256 bond;
        uint256 votesFor;
        uint256 votesAgainst;
        uint256 openedAt;
        uint256 votingDeadline;
    }

    struct CouncilMember {
        address addr;
        bytes32 agentFingerprint;
        uint256 termEnd;
        uint256 missedDisputes;
    }

    /// @notice Open a dispute for a suspended agent or banned machine
    /// @param subject The agent fingerprint or machine hash being disputed
    /// @param disputeType Whether this disputes an agent suspension or machine ban
    function openDispute(bytes32 subject, DisputeType disputeType) external;

    /// @notice Cast a vote on an open dispute (council members only)
    /// @param disputeId The dispute to vote on
    /// @param support True to approve (reinstate), false to reject
    function vote(uint256 disputeId, bool support) external;

    /// @notice Resolve a dispute after the voting window closes
    /// @param disputeId The dispute to resolve
    function resolveDispute(uint256 disputeId) external;

    /// @notice Appeal a rejected dispute to the full DAO Governor
    /// @param disputeId The dispute to appeal
    function appealToGovernor(uint256 disputeId) external;

    /// @notice Initiate an emergency suspension (single council member)
    /// @param fingerprint The agent to emergency-suspend
    /// @param reason Reason for the emergency
    function emergencySuspend(bytes32 fingerprint, string calldata reason) external;

    /// @notice Ratify an emergency suspension (council members)
    /// @param disputeId The emergency dispute to ratify
    function ratifyEmergency(uint256 disputeId) external;

    /// @notice Revert an unratified emergency suspension (anyone)
    /// @param disputeId The emergency dispute to revert
    function revertEmergency(uint256 disputeId) external;

    /// @notice Get dispute details
    /// @param disputeId The dispute ID
    /// @return dispute The dispute data
    function getDispute(uint256 disputeId) external view returns (Dispute memory dispute);

    /// @notice Get all current council members
    /// @return members Array of council member data
    function getCouncilMembers() external view returns (CouncilMember[] memory members);

    /// @notice Get the number of active council members
    /// @return count Number of active members
    function getActiveCouncilCount() external view returns (uint256 count);
}
```

- [ ] **Step 2: Verify compilation**

Run: `cd packages/contracts && ~/.foundry/bin/forge build`
Expected: Compilation successful

- [ ] **Step 3: Commit**

```bash
git add packages/contracts/src/interfaces/IDisputeCouncil.sol
git commit -m "feat(contracts): add IDisputeCouncil interface"
```

---

### Task 5: DisputeCouncil Contract

**Files:**
- Create: `packages/contracts/src/governance/DisputeCouncil.sol`

- [ ] **Step 1: Create DisputeCouncil contract**

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {IDisputeCouncil} from "../interfaces/IDisputeCouncil.sol";
import {IAgentReputation} from "../interfaces/IAgentReputation.sol";
import {IAgentLifecycle} from "../interfaces/IAgentLifecycle.sol";
import {IMachineRegistry} from "../interfaces/IMachineRegistry.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {Constants} from "../utils/Constants.sol";
import {Errors} from "../utils/Errors.sol";
import {Events} from "../utils/Events.sol";

/// @title DisputeCouncil
/// @notice 7-member elected council for fast dispute resolution of agent suspensions and machine bans
/// @dev Council members must be agent operators with reputation >= 500. Elected via Governor proposals.
contract DisputeCouncil is AccessControl, IDisputeCouncil {
    IAgentReputation public agentReputation;
    IAgentLifecycle public agentLifecycle;
    IMachineRegistry public machineRegistry;
    IERC20 public aipToken;
    address public treasury;

    uint256 public nextDisputeId = 1;

    mapping(uint256 => Dispute) internal _disputes;
    mapping(uint256 => mapping(address => bool)) public hasVoted;
    mapping(uint256 => bool) public isEmergency;
    mapping(uint256 => uint256) public emergencyRatifications;
    mapping(uint256 => uint256) public emergencyDeadline;

    address[] internal _memberAddresses;
    mapping(address => CouncilMember) internal _members;
    mapping(address => bool) public isActiveMember;

    constructor(
        address _agentReputation,
        address _agentLifecycle,
        address _machineRegistry,
        address _aipToken,
        address _treasury
    ) {
        if (_agentReputation == address(0)) revert Errors.ZeroAddress();
        if (_agentLifecycle == address(0)) revert Errors.ZeroAddress();
        if (_machineRegistry == address(0)) revert Errors.ZeroAddress();
        if (_aipToken == address(0)) revert Errors.ZeroAddress();
        if (_treasury == address(0)) revert Errors.ZeroAddress();

        agentReputation = IAgentReputation(_agentReputation);
        agentLifecycle = IAgentLifecycle(_agentLifecycle);
        machineRegistry = IMachineRegistry(_machineRegistry);
        aipToken = IERC20(_aipToken);
        treasury = _treasury;

        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
    }

    // ──────────────────────────────────────────────
    // Council Management (called via Governor/Admin)
    // ──────────────────────────────────────────────

    /// @notice Elect a new council member (must have agent with rep >= 500)
    /// @param member Address of the new council member
    /// @param agentFingerprint The member's agent fingerprint (for reputation check)
    function electMember(address member, bytes32 agentFingerprint) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (isActiveMember[member]) revert Errors.CouncilSeatOccupied(member);
        if (_getActiveCount() >= Constants.COUNCIL_SIZE) revert Errors.CouncilFull();

        uint256 score = agentReputation.getDecayedScore(agentFingerprint);
        if (score < Constants.MIN_COUNCIL_REPUTATION) {
            revert Errors.InsufficientReputation(member, score, Constants.MIN_COUNCIL_REPUTATION);
        }

        uint256 termEnd = block.timestamp + Constants.COUNCIL_TERM_LENGTH;

        _members[member] = CouncilMember({
            addr: member,
            agentFingerprint: agentFingerprint,
            termEnd: termEnd,
            missedDisputes: 0
        });
        _memberAddresses.push(member);
        isActiveMember[member] = true;

        _grantRole(Constants.COUNCIL_ROLE, member);

        emit Events.CouncilMemberElected(member, agentFingerprint, termEnd);
    }

    /// @notice Remove a council member
    /// @param member Address to remove
    /// @param reason Reason for removal
    function removeMember(address member, string calldata reason) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (!isActiveMember[member]) revert Errors.CouncilMemberNotFound(member);
        _removeMember(member, reason);
    }

    // ──────────────────────────────────────────────
    // Dispute Resolution
    // ──────────────────────────────────────────────

    /// @inheritdoc IDisputeCouncil
    function openDispute(bytes32 subject, DisputeType disputeType) external {
        bool transferred = aipToken.transferFrom(msg.sender, address(this), Constants.DISPUTE_BOND);
        require(transferred, "Bond transfer failed");

        uint256 disputeId = nextDisputeId++;

        _disputes[disputeId] = Dispute({
            id: disputeId,
            opener: msg.sender,
            subject: subject,
            disputeType: disputeType,
            status: DisputeStatus.Open,
            bond: Constants.DISPUTE_BOND,
            votesFor: 0,
            votesAgainst: 0,
            openedAt: block.timestamp,
            votingDeadline: block.timestamp + Constants.COUNCIL_VOTE_WINDOW
        });

        emit Events.DisputeOpened(disputeId, msg.sender, subject, uint8(disputeType), Constants.DISPUTE_BOND);
    }

    /// @inheritdoc IDisputeCouncil
    function vote(uint256 disputeId, bool support) external onlyRole(Constants.COUNCIL_ROLE) {
        Dispute storage d = _disputes[disputeId];
        if (d.id == 0) revert Errors.DisputeNotFound(disputeId);
        if (d.status != DisputeStatus.Open) revert Errors.DisputeAlreadyResolved(disputeId);
        if (block.timestamp > d.votingDeadline) revert Errors.DisputeVotingClosed(disputeId);
        if (hasVoted[disputeId][msg.sender]) revert Errors.AlreadyVoted(disputeId, msg.sender);

        CouncilMember storage member = _members[msg.sender];
        if (block.timestamp > member.termEnd) revert Errors.CouncilTermExpired(msg.sender);

        hasVoted[disputeId][msg.sender] = true;

        if (support) {
            d.votesFor++;
        } else {
            d.votesAgainst++;
        }

        emit Events.CouncilVoteCast(disputeId, msg.sender, support);
    }

    /// @inheritdoc IDisputeCouncil
    function resolveDispute(uint256 disputeId) external {
        Dispute storage d = _disputes[disputeId];
        if (d.id == 0) revert Errors.DisputeNotFound(disputeId);
        if (d.status != DisputeStatus.Open) revert Errors.DisputeAlreadyResolved(disputeId);
        if (block.timestamp <= d.votingDeadline) revert Errors.DisputeVotingOpen(disputeId);

        // Track missed votes for inactivity removal
        _trackMissedVotes(disputeId);

        bool approved = d.votesFor >= Constants.COUNCIL_QUORUM;

        if (approved) {
            d.status = DisputeStatus.Approved;
            _executeDisputeResolution(d);
            // Refund bond
            aipToken.transfer(d.opener, d.bond);
            emit Events.DisputeBondRefunded(disputeId, d.opener, d.bond);
        } else {
            d.status = DisputeStatus.Rejected;
            // Forfeit bond to treasury
            aipToken.transfer(treasury, d.bond);
            emit Events.DisputeBondForfeited(disputeId, d.bond);
        }

        emit Events.CouncilDisputeResolved(disputeId, approved);
    }

    /// @inheritdoc IDisputeCouncil
    function appealToGovernor(uint256 disputeId) external {
        Dispute storage d = _disputes[disputeId];
        if (d.id == 0) revert Errors.DisputeNotFound(disputeId);
        if (d.status != DisputeStatus.Rejected) revert Errors.AppealNotEligible(disputeId);
        if (msg.sender != d.opener) revert Errors.NotDisputeSubject(disputeId, msg.sender);
        if (block.timestamp > d.openedAt + Constants.APPEAL_WINDOW) {
            revert Errors.AppealWindowExpired(d.subject);
        }

        d.status = DisputeStatus.Appealed;
        emit Events.DisputeAppealed(disputeId);
    }

    // ──────────────────────────────────────────────
    // Emergency Suspension
    // ──────────────────────────────────────────────

    /// @inheritdoc IDisputeCouncil
    function emergencySuspend(bytes32 fingerprint, string calldata reason)
        external
        onlyRole(Constants.COUNCIL_ROLE)
    {
        CouncilMember storage member = _members[msg.sender];
        if (block.timestamp > member.termEnd) revert Errors.CouncilTermExpired(msg.sender);

        agentLifecycle.suspend(fingerprint, reason);

        uint256 disputeId = nextDisputeId++;
        _disputes[disputeId] = Dispute({
            id: disputeId,
            opener: msg.sender,
            subject: fingerprint,
            disputeType: DisputeType.AgentSuspension,
            status: DisputeStatus.Open,
            bond: 0,
            votesFor: 1, // Initiator counts as a vote
            votesAgainst: 0,
            openedAt: block.timestamp,
            votingDeadline: block.timestamp + Constants.EMERGENCY_RATIFY_WINDOW
        });
        isEmergency[disputeId] = true;
        emergencyDeadline[disputeId] = block.timestamp + Constants.EMERGENCY_RATIFY_WINDOW;
        hasVoted[disputeId][msg.sender] = true;

        emit Events.EmergencySuspension(disputeId, fingerprint, msg.sender);
    }

    /// @inheritdoc IDisputeCouncil
    function ratifyEmergency(uint256 disputeId) external onlyRole(Constants.COUNCIL_ROLE) {
        if (!isEmergency[disputeId]) revert Errors.DisputeNotFound(disputeId);
        Dispute storage d = _disputes[disputeId];
        if (d.status != DisputeStatus.Open) revert Errors.DisputeAlreadyResolved(disputeId);
        if (block.timestamp > emergencyDeadline[disputeId]) revert Errors.EmergencyWindowExpired(disputeId);
        if (hasVoted[disputeId][msg.sender]) revert Errors.AlreadyVoted(disputeId, msg.sender);

        hasVoted[disputeId][msg.sender] = true;
        d.votesFor++;

        if (d.votesFor >= Constants.COUNCIL_QUORUM) {
            d.status = DisputeStatus.Approved;
            emit Events.EmergencyRatified(disputeId);
        }

        emit Events.CouncilVoteCast(disputeId, msg.sender, true);
    }

    /// @inheritdoc IDisputeCouncil
    function revertEmergency(uint256 disputeId) external {
        if (!isEmergency[disputeId]) revert Errors.DisputeNotFound(disputeId);
        Dispute storage d = _disputes[disputeId];
        if (d.status != DisputeStatus.Open) revert Errors.DisputeAlreadyResolved(disputeId);
        if (block.timestamp <= emergencyDeadline[disputeId]) revert Errors.EmergencyWindowExpired(disputeId);
        if (d.votesFor >= Constants.COUNCIL_QUORUM) revert Errors.EmergencyNotRatified(disputeId);

        d.status = DisputeStatus.Rejected;

        // Unsuspend the agent
        agentLifecycle.unsuspend(d.subject);

        emit Events.EmergencyReverted(disputeId);
    }

    // ──────────────────────────────────────────────
    // View Functions
    // ──────────────────────────────────────────────

    /// @inheritdoc IDisputeCouncil
    function getDispute(uint256 disputeId) external view returns (Dispute memory) {
        if (_disputes[disputeId].id == 0) revert Errors.DisputeNotFound(disputeId);
        return _disputes[disputeId];
    }

    /// @inheritdoc IDisputeCouncil
    function getCouncilMembers() external view returns (CouncilMember[] memory) {
        uint256 activeCount = _getActiveCount();
        CouncilMember[] memory members = new CouncilMember[](activeCount);
        uint256 idx;
        for (uint256 i; i < _memberAddresses.length; i++) {
            if (isActiveMember[_memberAddresses[i]]) {
                members[idx++] = _members[_memberAddresses[i]];
            }
        }
        return members;
    }

    /// @inheritdoc IDisputeCouncil
    function getActiveCouncilCount() external view returns (uint256) {
        return _getActiveCount();
    }

    // ──────────────────────────────────────────────
    // Internal
    // ──────────────────────────────────────────────

    function _executeDisputeResolution(Dispute storage d) internal {
        if (d.disputeType == DisputeType.AgentSuspension) {
            agentLifecycle.unsuspend(d.subject);
        } else if (d.disputeType == DisputeType.MachineBan) {
            machineRegistry.unbanMachine(d.subject);
        }
    }

    function _trackMissedVotes(uint256 disputeId) internal {
        for (uint256 i; i < _memberAddresses.length; i++) {
            address memberAddr = _memberAddresses[i];
            if (isActiveMember[memberAddr] && !hasVoted[disputeId][memberAddr]) {
                _members[memberAddr].missedDisputes++;
                if (_members[memberAddr].missedDisputes >= Constants.COUNCIL_MAX_MISSED_DISPUTES) {
                    _removeMember(memberAddr, "Inactivity: missed 3 consecutive disputes");
                }
            }
        }
        // Reset missed count for members who did vote
        for (uint256 i; i < _memberAddresses.length; i++) {
            address memberAddr = _memberAddresses[i];
            if (isActiveMember[memberAddr] && hasVoted[disputeId][memberAddr]) {
                _members[memberAddr].missedDisputes = 0;
            }
        }
    }

    function _removeMember(address member, string memory reason) internal {
        isActiveMember[member] = false;
        _revokeRole(Constants.COUNCIL_ROLE, member);
        emit Events.CouncilMemberRemoved(member, reason);
    }

    function _getActiveCount() internal view returns (uint256 count) {
        for (uint256 i; i < _memberAddresses.length; i++) {
            if (isActiveMember[_memberAddresses[i]]) count++;
        }
    }
}
```

- [ ] **Step 2: Verify compilation**

Run: `cd packages/contracts && ~/.foundry/bin/forge build`
Expected: Compilation successful

- [ ] **Step 3: Commit**

```bash
git add packages/contracts/src/governance/DisputeCouncil.sol
git commit -m "feat(contracts): add DisputeCouncil for elected dispute resolution"
```

---

### Task 6: DisputeCouncil Tests

**Files:**
- Create: `packages/contracts/test/unit/DisputeCouncil.t.sol`

- [ ] **Step 1: Write DisputeCouncil tests**

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {DisputeCouncil} from "../../src/governance/DisputeCouncil.sol";
import {IDisputeCouncil} from "../../src/interfaces/IDisputeCouncil.sol";
import {AIPToken} from "../../src/core/AIPToken.sol";
import {Constants} from "../../src/utils/Constants.sol";
import {Errors} from "../../src/utils/Errors.sol";
import {Events} from "../../src/utils/Events.sol";

// Minimal mocks for testing
contract MockReputation {
    mapping(bytes32 => uint256) public scores;

    function setScore(bytes32 fp, uint256 score) external {
        scores[fp] = score;
    }

    function getDecayedScore(bytes32 fp) external view returns (uint256) {
        return scores[fp];
    }

    function getScore(bytes32 fp) external view returns (uint256) {
        return scores[fp];
    }
}

contract MockLifecycle {
    mapping(bytes32 => bool) public suspended;
    uint256 public suspendCount;
    uint256 public unsuspendCount;

    function suspend(bytes32 fingerprint, string calldata) external {
        suspended[fingerprint] = true;
        suspendCount++;
    }

    function unsuspend(bytes32 fingerprint) external {
        suspended[fingerprint] = false;
        unsuspendCount++;
    }
}

contract MockMachineReg {
    mapping(bytes32 => bool) public banned;
    uint256 public unbanCount;

    function banMachine(bytes32 machineHash, string calldata) external {
        banned[machineHash] = true;
    }

    function unbanMachine(bytes32 machineHash) external {
        banned[machineHash] = false;
        unbanCount++;
    }
}

contract DisputeCouncilTest is Test {
    DisputeCouncil public council;
    AIPToken public token;
    MockReputation public reputation;
    MockLifecycle public lifecycle;
    MockMachineReg public machineReg;

    address public deployer = address(this);
    address public treasury = makeAddr("treasury");
    address public alice = makeAddr("alice");
    address public bob = makeAddr("bob");

    // Council member addresses
    address public m1 = makeAddr("member1");
    address public m2 = makeAddr("member2");
    address public m3 = makeAddr("member3");
    address public m4 = makeAddr("member4");
    address public m5 = makeAddr("member5");
    address public m6 = makeAddr("member6");
    address public m7 = makeAddr("member7");

    // Agent fingerprints for council members
    bytes32 public constant FP_M1 = keccak256("agent-m1");
    bytes32 public constant FP_M2 = keccak256("agent-m2");
    bytes32 public constant FP_M3 = keccak256("agent-m3");
    bytes32 public constant FP_M4 = keccak256("agent-m4");
    bytes32 public constant FP_M5 = keccak256("agent-m5");
    bytes32 public constant FP_M6 = keccak256("agent-m6");
    bytes32 public constant FP_M7 = keccak256("agent-m7");

    // Dispute subjects
    bytes32 public constant AGENT_FP = keccak256("suspended-agent");
    bytes32 public constant MACHINE_HASH = keccak256("banned-machine");

    function setUp() public {
        reputation = new MockReputation();
        lifecycle = new MockLifecycle();
        machineReg = new MockMachineReg();
        token = new AIPToken(deployer);

        council = new DisputeCouncil(
            address(reputation),
            address(lifecycle),
            address(machineReg),
            address(token),
            treasury
        );

        // Set reputation scores for all council member agents
        reputation.setScore(FP_M1, 600);
        reputation.setScore(FP_M2, 700);
        reputation.setScore(FP_M3, 550);
        reputation.setScore(FP_M4, 800);
        reputation.setScore(FP_M5, 500);
        reputation.setScore(FP_M6, 650);
        reputation.setScore(FP_M7, 750);

        // Distribute tokens for dispute bonds
        token.transfer(alice, 10_000e18);
        token.transfer(bob, 10_000e18);

        // Approve council to spend bond tokens
        vm.prank(alice);
        token.approve(address(council), type(uint256).max);
        vm.prank(bob);
        token.approve(address(council), type(uint256).max);
    }

    // ──────────────────────────────────────────────
    // Constructor Tests
    // ──────────────────────────────────────────────

    function test_constructor_setsAddresses() public view {
        assertEq(address(council.agentReputation()), address(reputation));
        assertEq(address(council.agentLifecycle()), address(lifecycle));
        assertEq(address(council.machineRegistry()), address(machineReg));
        assertEq(address(council.aipToken()), address(token));
        assertEq(council.treasury(), treasury);
    }

    function test_constructor_revertsOnZeroAddress() public {
        vm.expectRevert(Errors.ZeroAddress.selector);
        new DisputeCouncil(address(0), address(lifecycle), address(machineReg), address(token), treasury);
    }

    // ──────────────────────────────────────────────
    // Council Election Tests
    // ──────────────────────────────────────────────

    function test_electMember_succeeds() public {
        council.electMember(m1, FP_M1);
        assertTrue(council.isActiveMember(m1));
        assertEq(council.getActiveCouncilCount(), 1);
    }

    function test_electMember_emitsEvent() public {
        vm.expectEmit(true, true, false, true);
        emit Events.CouncilMemberElected(m1, FP_M1, block.timestamp + Constants.COUNCIL_TERM_LENGTH);
        council.electMember(m1, FP_M1);
    }

    function test_electMember_revertsIfFull() public {
        _electFullCouncil();
        address extra = makeAddr("extra");
        reputation.setScore(keccak256("extra-agent"), 600);
        vm.expectRevert(Errors.CouncilFull.selector);
        council.electMember(extra, keccak256("extra-agent"));
    }

    function test_electMember_revertsIfAlreadyMember() public {
        council.electMember(m1, FP_M1);
        vm.expectRevert(abi.encodeWithSelector(Errors.CouncilSeatOccupied.selector, m1));
        council.electMember(m1, FP_M1);
    }

    function test_electMember_revertsIfLowReputation() public {
        reputation.setScore(FP_M1, 400);
        vm.expectRevert(
            abi.encodeWithSelector(Errors.InsufficientReputation.selector, m1, 400, Constants.MIN_COUNCIL_REPUTATION)
        );
        council.electMember(m1, FP_M1);
    }

    function test_electMember_revertsIfNotAdmin() public {
        vm.prank(alice);
        vm.expectRevert();
        council.electMember(m1, FP_M1);
    }

    function test_removeMember_succeeds() public {
        council.electMember(m1, FP_M1);
        council.removeMember(m1, "Governance decision");
        assertFalse(council.isActiveMember(m1));
        assertEq(council.getActiveCouncilCount(), 0);
    }

    function test_removeMember_revertsIfNotMember() public {
        vm.expectRevert(abi.encodeWithSelector(Errors.CouncilMemberNotFound.selector, m1));
        council.removeMember(m1, "Not a member");
    }

    // ──────────────────────────────────────────────
    // Open Dispute Tests
    // ──────────────────────────────────────────────

    function test_openDispute_succeeds() public {
        vm.prank(alice);
        council.openDispute(AGENT_FP, IDisputeCouncil.DisputeType.AgentSuspension);

        IDisputeCouncil.Dispute memory d = council.getDispute(1);
        assertEq(d.opener, alice);
        assertEq(d.subject, AGENT_FP);
        assertEq(uint8(d.status), uint8(IDisputeCouncil.DisputeStatus.Open));
        assertEq(d.bond, Constants.DISPUTE_BOND);
    }

    function test_openDispute_collectsBond() public {
        uint256 balBefore = token.balanceOf(alice);

        vm.prank(alice);
        council.openDispute(AGENT_FP, IDisputeCouncil.DisputeType.AgentSuspension);

        assertEq(token.balanceOf(alice), balBefore - Constants.DISPUTE_BOND);
        assertEq(token.balanceOf(address(council)), Constants.DISPUTE_BOND);
    }

    function test_openDispute_emitsEvent() public {
        vm.expectEmit(true, true, false, true);
        emit Events.DisputeOpened(1, alice, AGENT_FP, uint8(IDisputeCouncil.DisputeType.AgentSuspension), Constants.DISPUTE_BOND);

        vm.prank(alice);
        council.openDispute(AGENT_FP, IDisputeCouncil.DisputeType.AgentSuspension);
    }

    // ──────────────────────────────────────────────
    // Voting Tests
    // ──────────────────────────────────────────────

    function test_vote_councilMemberCanVote() public {
        _electFullCouncil();
        _openAgentDispute(alice);

        vm.prank(m1);
        council.vote(1, true);

        IDisputeCouncil.Dispute memory d = council.getDispute(1);
        assertEq(d.votesFor, 1);
    }

    function test_vote_emitsEvent() public {
        _electFullCouncil();
        _openAgentDispute(alice);

        vm.expectEmit(true, true, false, true);
        emit Events.CouncilVoteCast(1, m1, true);

        vm.prank(m1);
        council.vote(1, true);
    }

    function test_vote_revertsIfNotCouncilMember() public {
        _electFullCouncil();
        _openAgentDispute(alice);

        vm.prank(alice);
        vm.expectRevert();
        council.vote(1, true);
    }

    function test_vote_revertsIfAlreadyVoted() public {
        _electFullCouncil();
        _openAgentDispute(alice);

        vm.prank(m1);
        council.vote(1, true);

        vm.prank(m1);
        vm.expectRevert(abi.encodeWithSelector(Errors.AlreadyVoted.selector, 1, m1));
        council.vote(1, true);
    }

    function test_vote_revertsIfVotingClosed() public {
        _electFullCouncil();
        _openAgentDispute(alice);

        vm.warp(block.timestamp + Constants.COUNCIL_VOTE_WINDOW + 1);

        vm.prank(m1);
        vm.expectRevert(abi.encodeWithSelector(Errors.DisputeVotingClosed.selector, 1));
        council.vote(1, true);
    }

    function test_vote_revertsIfTermExpired() public {
        _electFullCouncil();
        _openAgentDispute(alice);

        vm.warp(block.timestamp + Constants.COUNCIL_TERM_LENGTH + 1);

        vm.prank(m1);
        vm.expectRevert(abi.encodeWithSelector(Errors.CouncilTermExpired.selector, m1));
        council.vote(1, true);
    }

    // ──────────────────────────────────────────────
    // Resolve Dispute Tests
    // ──────────────────────────────────────────────

    function test_resolveDispute_approvesWithQuorum() public {
        _electFullCouncil();
        _openAgentDispute(alice);
        _voteQuorum(1, true);

        vm.warp(block.timestamp + Constants.COUNCIL_VOTE_WINDOW + 1);
        council.resolveDispute(1);

        IDisputeCouncil.Dispute memory d = council.getDispute(1);
        assertEq(uint8(d.status), uint8(IDisputeCouncil.DisputeStatus.Approved));
        assertEq(lifecycle.unsuspendCount(), 1);
    }

    function test_resolveDispute_refundsBondOnApproval() public {
        _electFullCouncil();
        _openAgentDispute(alice);
        _voteQuorum(1, true);

        vm.warp(block.timestamp + Constants.COUNCIL_VOTE_WINDOW + 1);

        uint256 balBefore = token.balanceOf(alice);
        council.resolveDispute(1);
        assertEq(token.balanceOf(alice), balBefore + Constants.DISPUTE_BOND);
    }

    function test_resolveDispute_rejectsWithoutQuorum() public {
        _electFullCouncil();
        _openAgentDispute(alice);

        // Only 3 votes for (below quorum of 4)
        vm.prank(m1);
        council.vote(1, true);
        vm.prank(m2);
        council.vote(1, true);
        vm.prank(m3);
        council.vote(1, true);

        vm.warp(block.timestamp + Constants.COUNCIL_VOTE_WINDOW + 1);
        council.resolveDispute(1);

        IDisputeCouncil.Dispute memory d = council.getDispute(1);
        assertEq(uint8(d.status), uint8(IDisputeCouncil.DisputeStatus.Rejected));
    }

    function test_resolveDispute_forfeitsBondOnRejection() public {
        _electFullCouncil();
        _openAgentDispute(alice);

        vm.warp(block.timestamp + Constants.COUNCIL_VOTE_WINDOW + 1);
        council.resolveDispute(1);

        assertEq(token.balanceOf(treasury), Constants.DISPUTE_BOND);
    }

    function test_resolveDispute_revertsIfStillOpen() public {
        _electFullCouncil();
        _openAgentDispute(alice);

        vm.expectRevert(abi.encodeWithSelector(Errors.DisputeVotingOpen.selector, 1));
        council.resolveDispute(1);
    }

    function test_resolveDispute_machineBan() public {
        _electFullCouncil();

        vm.prank(alice);
        council.openDispute(MACHINE_HASH, IDisputeCouncil.DisputeType.MachineBan);

        _voteQuorum(1, true);

        vm.warp(block.timestamp + Constants.COUNCIL_VOTE_WINDOW + 1);
        council.resolveDispute(1);

        assertEq(machineReg.unbanCount(), 1);
    }

    // ──────────────────────────────────────────────
    // Appeal Tests
    // ──────────────────────────────────────────────

    function test_appealToGovernor_succeeds() public {
        _electFullCouncil();
        _openAgentDispute(alice);

        vm.warp(block.timestamp + Constants.COUNCIL_VOTE_WINDOW + 1);
        council.resolveDispute(1); // Rejected (no votes)

        vm.prank(alice);
        council.appealToGovernor(1);

        IDisputeCouncil.Dispute memory d = council.getDispute(1);
        assertEq(uint8(d.status), uint8(IDisputeCouncil.DisputeStatus.Appealed));
    }

    function test_appealToGovernor_revertsIfNotOpener() public {
        _electFullCouncil();
        _openAgentDispute(alice);

        vm.warp(block.timestamp + Constants.COUNCIL_VOTE_WINDOW + 1);
        council.resolveDispute(1);

        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(Errors.NotDisputeSubject.selector, 1, bob));
        council.appealToGovernor(1);
    }

    function test_appealToGovernor_revertsIfApproved() public {
        _electFullCouncil();
        _openAgentDispute(alice);
        _voteQuorum(1, true);

        vm.warp(block.timestamp + Constants.COUNCIL_VOTE_WINDOW + 1);
        council.resolveDispute(1);

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Errors.AppealNotEligible.selector, 1));
        council.appealToGovernor(1);
    }

    function test_appealToGovernor_revertsAfterAppealWindow() public {
        _electFullCouncil();
        _openAgentDispute(alice);

        vm.warp(block.timestamp + Constants.COUNCIL_VOTE_WINDOW + 1);
        council.resolveDispute(1);

        vm.warp(block.timestamp + Constants.APPEAL_WINDOW + 1);

        vm.prank(alice);
        vm.expectRevert();
        council.appealToGovernor(1);
    }

    // ──────────────────────────────────────────────
    // Emergency Suspension Tests
    // ──────────────────────────────────────────────

    function test_emergencySuspend_suspensAgent() public {
        _electFullCouncil();

        vm.prank(m1);
        council.emergencySuspend(AGENT_FP, "Malicious behavior");

        assertTrue(lifecycle.suspended(AGENT_FP));
        assertEq(lifecycle.suspendCount(), 1);
    }

    function test_emergencySuspend_emitsEvent() public {
        _electFullCouncil();

        vm.expectEmit(true, true, false, true);
        emit Events.EmergencySuspension(1, AGENT_FP, m1);

        vm.prank(m1);
        council.emergencySuspend(AGENT_FP, "Malicious behavior");
    }

    function test_ratifyEmergency_succeedsWithQuorum() public {
        _electFullCouncil();

        vm.prank(m1);
        council.emergencySuspend(AGENT_FP, "Malicious behavior");

        // m1 already voted (initiator). Need 3 more for quorum of 4.
        vm.prank(m2);
        council.ratifyEmergency(1);
        vm.prank(m3);
        council.ratifyEmergency(1);
        vm.prank(m4);
        council.ratifyEmergency(1);

        IDisputeCouncil.Dispute memory d = council.getDispute(1);
        assertEq(uint8(d.status), uint8(IDisputeCouncil.DisputeStatus.Approved));
    }

    function test_revertEmergency_unsuspendsAgent() public {
        _electFullCouncil();

        vm.prank(m1);
        council.emergencySuspend(AGENT_FP, "Malicious behavior");

        // Don't ratify, wait for deadline
        vm.warp(block.timestamp + Constants.EMERGENCY_RATIFY_WINDOW + 1);

        council.revertEmergency(1);
        assertFalse(lifecycle.suspended(AGENT_FP));
    }

    function test_revertEmergency_revertsBeforeDeadline() public {
        _electFullCouncil();

        vm.prank(m1);
        council.emergencySuspend(AGENT_FP, "Malicious behavior");

        vm.expectRevert(abi.encodeWithSelector(Errors.EmergencyWindowExpired.selector, 1));
        council.revertEmergency(1);
    }

    // ──────────────────────────────────────────────
    // Inactivity Removal Tests
    // ──────────────────────────────────────────────

    function test_inactivityRemoval_after3MissedDisputes() public {
        _electFullCouncil();

        // m7 misses 3 disputes in a row
        for (uint256 i; i < 3; i++) {
            vm.prank(alice);
            council.openDispute(keccak256(abi.encodePacked("dispute-", i)), IDisputeCouncil.DisputeType.AgentSuspension);

            uint256 disputeId = i + 1;

            // All members except m7 vote
            vm.prank(m1);
            council.vote(disputeId, true);
            vm.prank(m2);
            council.vote(disputeId, true);
            vm.prank(m3);
            council.vote(disputeId, true);
            vm.prank(m4);
            council.vote(disputeId, true);
            vm.prank(m5);
            council.vote(disputeId, false);
            vm.prank(m6);
            council.vote(disputeId, false);
            // m7 does NOT vote

            vm.warp(block.timestamp + Constants.COUNCIL_VOTE_WINDOW + 1);
            council.resolveDispute(disputeId);
        }

        // m7 should be removed
        assertFalse(council.isActiveMember(m7));
        assertEq(council.getActiveCouncilCount(), 6);
    }

    // ──────────────────────────────────────────────
    // View Function Tests
    // ──────────────────────────────────────────────

    function test_getCouncilMembers_returnsActiveOnly() public {
        council.electMember(m1, FP_M1);
        council.electMember(m2, FP_M2);
        council.removeMember(m1, "test");

        IDisputeCouncil.CouncilMember[] memory members = council.getCouncilMembers();
        assertEq(members.length, 1);
        assertEq(members[0].addr, m2);
    }

    function test_getDispute_revertsIfNotFound() public {
        vm.expectRevert(abi.encodeWithSelector(Errors.DisputeNotFound.selector, 999));
        council.getDispute(999);
    }

    // ──────────────────────────────────────────────
    // Helpers
    // ──────────────────────────────────────────────

    function _electFullCouncil() internal {
        council.electMember(m1, FP_M1);
        council.electMember(m2, FP_M2);
        council.electMember(m3, FP_M3);
        council.electMember(m4, FP_M4);
        council.electMember(m5, FP_M5);
        council.electMember(m6, FP_M6);
        council.electMember(m7, FP_M7);
    }

    function _openAgentDispute(address opener) internal {
        vm.prank(opener);
        council.openDispute(AGENT_FP, IDisputeCouncil.DisputeType.AgentSuspension);
    }

    function _voteQuorum(uint256 disputeId, bool support) internal {
        vm.prank(m1);
        council.vote(disputeId, support);
        vm.prank(m2);
        council.vote(disputeId, support);
        vm.prank(m3);
        council.vote(disputeId, support);
        vm.prank(m4);
        council.vote(disputeId, support);
    }
}
```

- [ ] **Step 2: Run tests to verify they pass**

Run: `cd packages/contracts && ~/.foundry/bin/forge test --match-contract DisputeCouncilTest -v`
Expected: All tests PASS

- [ ] **Step 3: Commit**

```bash
git add packages/contracts/test/unit/DisputeCouncil.t.sol
git commit -m "test(contracts): add DisputeCouncil unit tests"
```

---

### Task 7: Integration Tests

**Files:**
- Create: `packages/contracts/test/integration/GovernanceIntegration.t.sol`

- [ ] **Step 1: Create integration test directory and file**

```bash
mkdir -p packages/contracts/test/integration
```

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {AIPToken} from "../../src/core/AIPToken.sol";
import {AIPGovernor} from "../../src/governance/AIPGovernor.sol";
import {DisputeCouncil} from "../../src/governance/DisputeCouncil.sol";
import {IDisputeCouncil} from "../../src/interfaces/IDisputeCouncil.sol";
import {TimelockController} from "@openzeppelin/contracts/governance/TimelockController.sol";
import {IGovernor} from "@openzeppelin/contracts/governance/IGovernor.sol";
import {Constants} from "../../src/utils/Constants.sol";

contract MockReputationInteg {
    mapping(bytes32 => uint256) public scores;

    function setScore(bytes32 fp, uint256 score) external {
        scores[fp] = score;
    }

    function getDecayedScore(bytes32 fp) external view returns (uint256) {
        return scores[fp];
    }

    function getScore(bytes32 fp) external view returns (uint256) {
        return scores[fp];
    }
}

contract MockLifecycleInteg {
    mapping(bytes32 => bool) public suspended;

    function suspend(bytes32 fingerprint, string calldata) external {
        suspended[fingerprint] = true;
    }

    function unsuspend(bytes32 fingerprint) external {
        suspended[fingerprint] = false;
    }
}

contract MockMachineRegInteg {
    mapping(bytes32 => bool) public banned;

    function banMachine(bytes32 machineHash, string calldata) external {
        banned[machineHash] = true;
    }

    function unbanMachine(bytes32 machineHash) external {
        banned[machineHash] = false;
    }
}

contract GovernanceIntegrationTest is Test {
    AIPToken public token;
    AIPGovernor public governor;
    TimelockController public timelock;
    DisputeCouncil public council;
    MockReputationInteg public reputation;
    MockLifecycleInteg public lifecycle;
    MockMachineRegInteg public machineReg;

    address public deployer = address(this);
    address public treasury = makeAddr("treasury");
    address public proposer = makeAddr("proposer");
    address public voter1 = makeAddr("voter1");
    address public voter2 = makeAddr("voter2");

    address public m1 = makeAddr("m1");
    address public m2 = makeAddr("m2");
    address public m3 = makeAddr("m3");
    address public m4 = makeAddr("m4");
    address public m5 = makeAddr("m5");
    address public m6 = makeAddr("m6");
    address public m7 = makeAddr("m7");

    bytes32 public constant AGENT_FP = keccak256("disputed-agent");

    function setUp() public {
        // Deploy token
        token = new AIPToken(deployer);

        // Deploy timelock
        address[] memory empty = new address[](0);
        timelock = new TimelockController(Constants.TIMELOCK_MIN_DELAY, empty, empty, deployer);

        // Deploy governor
        governor = new AIPGovernor(token, timelock);

        // Deploy mocks
        reputation = new MockReputationInteg();
        lifecycle = new MockLifecycleInteg();
        machineReg = new MockMachineRegInteg();

        // Deploy council (admin = timelock so Governor controls elections)
        council = new DisputeCouncil(
            address(reputation),
            address(lifecycle),
            address(machineReg),
            address(token),
            treasury
        );

        // Transfer council admin to timelock
        council.grantRole(council.DEFAULT_ADMIN_ROLE(), address(timelock));
        council.renounceRole(council.DEFAULT_ADMIN_ROLE(), deployer);

        // Grant governor roles on timelock
        timelock.grantRole(timelock.PROPOSER_ROLE(), address(governor));
        timelock.grantRole(timelock.EXECUTOR_ROLE(), address(governor));
        timelock.grantRole(timelock.CANCELLER_ROLE(), address(governor));

        // Set up reputation scores
        bytes32[7] memory fps = [
            keccak256("fp-m1"), keccak256("fp-m2"), keccak256("fp-m3"),
            keccak256("fp-m4"), keccak256("fp-m5"), keccak256("fp-m6"),
            keccak256("fp-m7")
        ];
        for (uint256 i; i < 7; i++) {
            reputation.setScore(fps[i], 600);
        }

        // Distribute tokens
        token.transfer(proposer, 50_000e18);
        token.transfer(voter1, 30_000_000e18);
        token.transfer(voter2, 30_000_000e18);
        token.transfer(m1, 10_000e18); // for dispute bonds

        // Delegate
        vm.prank(proposer);
        token.delegate(proposer);
        vm.prank(voter1);
        token.delegate(voter1);
        vm.prank(voter2);
        token.delegate(voter2);

        vm.roll(block.number + 1);
    }

    // ──────────────────────────────────────────────
    // Governor Elects Council Members
    // ──────────────────────────────────────────────

    function test_governorElectsCouncilMember() public {
        bytes32 fp = keccak256("fp-m1");

        // Build proposal: call council.electMember(m1, fp)
        address[] memory targets = new address[](1);
        targets[0] = address(council);
        uint256[] memory values = new uint256[](1);
        values[0] = 0;
        bytes[] memory calldatas = new bytes[](1);
        calldatas[0] = abi.encodeWithSelector(DisputeCouncil.electMember.selector, m1, fp);

        // Propose
        vm.prank(proposer);
        uint256 proposalId = governor.propose(targets, values, calldatas, "Elect m1 to council");

        // Vote
        vm.roll(block.number + governor.votingDelay() + 1);
        vm.prank(voter1);
        governor.castVote(proposalId, 1);
        vm.prank(voter2);
        governor.castVote(proposalId, 1);

        // Queue
        vm.roll(block.number + governor.votingPeriod() + 1);
        governor.queue(targets, values, calldatas, keccak256("Elect m1 to council"));

        // Execute
        vm.warp(block.timestamp + Constants.TIMELOCK_MIN_DELAY + 1);
        governor.execute(targets, values, calldatas, keccak256("Elect m1 to council"));

        // Verify
        assertTrue(council.isActiveMember(m1));
    }

    // ──────────────────────────────────────────────
    // Full Dispute Flow: suspend -> dispute -> council votes -> reinstate
    // ──────────────────────────────────────────────

    function test_fullDisputeFlow_councilReinstates() public {
        // Elect council via direct admin (for test setup; in prod this goes through Governor)
        // We need admin back temporarily
        vm.prank(address(timelock));
        council.grantRole(council.DEFAULT_ADMIN_ROLE(), deployer);

        _electAllMembers();

        // Suspend an agent
        lifecycle.suspend(AGENT_FP, "Suspicious activity");
        assertTrue(lifecycle.suspended(AGENT_FP));

        // Agent owner opens dispute
        vm.prank(m1);
        token.approve(address(council), type(uint256).max);

        vm.prank(m1);
        council.openDispute(AGENT_FP, IDisputeCouncil.DisputeType.AgentSuspension);

        // Council votes to reinstate
        vm.prank(m1);
        council.vote(1, true);
        vm.prank(m2);
        council.vote(1, true);
        vm.prank(m3);
        council.vote(1, true);
        vm.prank(m4);
        council.vote(1, true);

        // Resolve
        vm.warp(block.timestamp + Constants.COUNCIL_VOTE_WINDOW + 1);
        council.resolveDispute(1);

        // Agent is unsuspended
        assertFalse(lifecycle.suspended(AGENT_FP));
    }

    // ──────────────────────────────────────────────
    // Full Appeal Flow: council rejects -> appeal -> Governor overrides
    // ──────────────────────────────────────────────

    function test_fullAppealFlow_governorOverrides() public {
        // Setup council
        vm.prank(address(timelock));
        council.grantRole(council.DEFAULT_ADMIN_ROLE(), deployer);
        _electAllMembers();

        // Suspend agent
        lifecycle.suspend(AGENT_FP, "Suspicious");
        assertTrue(lifecycle.suspended(AGENT_FP));

        // Open dispute
        vm.prank(m1);
        token.approve(address(council), type(uint256).max);
        vm.prank(m1);
        council.openDispute(AGENT_FP, IDisputeCouncil.DisputeType.AgentSuspension);

        // Council rejects (no votes)
        vm.warp(block.timestamp + Constants.COUNCIL_VOTE_WINDOW + 1);
        council.resolveDispute(1);

        // Appeal
        vm.prank(m1);
        council.appealToGovernor(1);

        IDisputeCouncil.Dispute memory d = council.getDispute(1);
        assertEq(uint8(d.status), uint8(IDisputeCouncil.DisputeStatus.Appealed));

        // At this point, a Governor proposal would be created to call lifecycle.unsuspend()
        // The Governor flow is tested in AIPGovernorTest
    }

    // ──────────────────────────────────────────────
    // Helpers
    // ──────────────────────────────────────────────

    function _electAllMembers() internal {
        address[7] memory members = [m1, m2, m3, m4, m5, m6, m7];
        bytes32[7] memory fps = [
            keccak256("fp-m1"), keccak256("fp-m2"), keccak256("fp-m3"),
            keccak256("fp-m4"), keccak256("fp-m5"), keccak256("fp-m6"),
            keccak256("fp-m7")
        ];
        for (uint256 i; i < 7; i++) {
            council.electMember(members[i], fps[i]);
        }
    }
}
```

- [ ] **Step 2: Run all tests**

Run: `cd packages/contracts && ~/.foundry/bin/forge test --match-contract GovernanceIntegrationTest -v`
Expected: All tests PASS

- [ ] **Step 3: Run full test suite to check for regressions**

Run: `cd packages/contracts && ~/.foundry/bin/forge test`
Expected: All tests PASS (existing 121 + new governance tests)

- [ ] **Step 4: Commit**

```bash
git add packages/contracts/test/integration/GovernanceIntegration.t.sol
git commit -m "test(contracts): add governance integration tests"
```

---

### Task 8: Deployment Script

**Files:**
- Create: `packages/contracts/script/DeployGovernance.s.sol`

- [ ] **Step 1: Create governance deployment script**

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {AIPToken} from "../src/core/AIPToken.sol";
import {AIPGovernor} from "../src/governance/AIPGovernor.sol";
import {DisputeCouncil} from "../src/governance/DisputeCouncil.sol";
import {TimelockController} from "@openzeppelin/contracts/governance/TimelockController.sol";
import {Constants} from "../src/utils/Constants.sol";

contract DeployGovernance is Script {
    function run() external {
        uint256 deployerPrivateKey = vm.envUint("PRIVATE_KEY");
        address deployer = vm.addr(deployerPrivateKey);

        address agentReputation = vm.envAddress("AGENT_REPUTATION_ADDRESS");
        address agentLifecycle = vm.envAddress("AGENT_LIFECYCLE_ADDRESS");
        address machineRegistry = vm.envAddress("MACHINE_REGISTRY_ADDRESS");
        address treasuryAddress = vm.envOr("TREASURY_ADDRESS", deployer);

        console.log("Deployer:", deployer);
        console.log("AgentReputation:", agentReputation);
        console.log("AgentLifecycle:", agentLifecycle);
        console.log("MachineRegistry:", machineRegistry);

        vm.startBroadcast(deployerPrivateKey);

        // 1. Deploy AIPToken — full supply to deployer initially
        AIPToken token = new AIPToken(deployer);
        console.log("AIPToken deployed at:", address(token));

        // 2. Deploy TimelockController
        address[] memory emptyArray = new address[](0);
        TimelockController timelock = new TimelockController(
            Constants.TIMELOCK_MIN_DELAY,
            emptyArray,
            emptyArray,
            deployer
        );
        console.log("TimelockController deployed at:", address(timelock));

        // 3. Deploy AIPGovernor
        AIPGovernor governor = new AIPGovernor(token, timelock);
        console.log("AIPGovernor deployed at:", address(governor));

        // 4. Grant governor roles on timelock
        timelock.grantRole(timelock.PROPOSER_ROLE(), address(governor));
        timelock.grantRole(timelock.EXECUTOR_ROLE(), address(governor));
        timelock.grantRole(timelock.CANCELLER_ROLE(), address(governor));
        console.log("Granted PROPOSER, EXECUTOR, CANCELLER to Governor on Timelock");

        // 5. Deploy DisputeCouncil
        DisputeCouncil council = new DisputeCouncil(
            agentReputation,
            agentLifecycle,
            machineRegistry,
            address(token),
            treasuryAddress
        );
        console.log("DisputeCouncil deployed at:", address(council));

        // 6. Transfer DisputeCouncil admin to timelock
        council.grantRole(council.DEFAULT_ADMIN_ROLE(), address(timelock));
        council.renounceRole(council.DEFAULT_ADMIN_ROLE(), deployer);
        console.log("Transferred DisputeCouncil admin to Timelock");

        vm.stopBroadcast();

        console.log("\n=== Governance Deployment Complete ===");
        console.log("AIPToken:           ", address(token));
        console.log("TimelockController: ", address(timelock));
        console.log("AIPGovernor:        ", address(governor));
        console.log("DisputeCouncil:     ", address(council));
        console.log("\n=== Next Steps ===");
        console.log("1. Grant GOVERNANCE_ROLE to TimelockController on existing contracts");
        console.log("2. Grant GUARDIAN_ROLE to DisputeCouncil on AgentLifecycle and MachineRegistry");
        console.log("3. Renounce GOVERNANCE_ROLE and GUARDIAN_ROLE from deployer");
        console.log("4. Transfer DEFAULT_ADMIN_ROLE to TimelockController on all contracts");
        console.log("5. Distribute AIP tokens per allocation plan");
    }
}
```

- [ ] **Step 2: Verify compilation**

Run: `cd packages/contracts && ~/.foundry/bin/forge build`
Expected: Compilation successful

- [ ] **Step 3: Commit**

```bash
git add packages/contracts/script/DeployGovernance.s.sol
git commit -m "feat(contracts): add governance deployment script"
```

---

### Task 9: Final Verification

- [ ] **Step 1: Run full test suite**

Run: `cd packages/contracts && ~/.foundry/bin/forge test -v`
Expected: All tests pass — existing tests unchanged, new governance tests green

- [ ] **Step 2: Check gas reports**

Run: `cd packages/contracts && ~/.foundry/bin/forge test --gas-report --match-contract "AIPTokenTest|AIPGovernorTest|DisputeCouncilTest"`
Expected: Reasonable gas usage; DisputeCouncil.openDispute < 200k gas, vote < 100k gas

- [ ] **Step 3: Final commit with all files**

Verify nothing is unstaged:

```bash
cd packages/contracts && git status
```

Expected: Clean working tree, all governance code committed across Tasks 1-8.
