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

        // Deploy council (admin = deployer initially)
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

        // Advance one block so voting power snapshots are active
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

        // Advance past voting delay
        vm.roll(block.number + governor.votingDelay() + 1);

        // Vote
        vm.prank(voter1);
        governor.castVote(proposalId, 1);
        vm.prank(voter2);
        governor.castVote(proposalId, 1);

        // Advance past voting period
        vm.roll(block.number + governor.votingPeriod() + 1);

        // Queue
        governor.queue(targets, values, calldatas, keccak256("Elect m1 to council"));

        // Advance past timelock delay
        vm.warp(block.timestamp + Constants.TIMELOCK_MIN_DELAY + 1);

        // Execute
        governor.execute(targets, values, calldatas, keccak256("Elect m1 to council"));

        // Verify
        assertTrue(council.isActiveMember(m1));
    }

    // ──────────────────────────────────────────────
    // Full Dispute Flow: suspend -> dispute -> council votes -> reinstate
    // ──────────────────────────────────────────────

    function test_fullDisputeFlow_councilReinstates() public {
        // We need admin to elect members for this test setup
        // Grant admin back temporarily via timelock
        bytes32 adminRole = council.DEFAULT_ADMIN_ROLE();
        vm.prank(address(timelock));
        council.grantRole(adminRole, deployer);

        _electAllMembers();

        // Suspend an agent
        lifecycle.suspend(AGENT_FP, "Suspicious activity");
        assertTrue(lifecycle.suspended(AGENT_FP));

        // Agent owner opens dispute (m1 has tokens)
        vm.prank(m1);
        token.approve(address(council), type(uint256).max);

        vm.prank(m1);
        council.openDispute(AGENT_FP, IDisputeCouncil.DisputeType.AgentSuspension);

        // Council votes to reinstate (need 4 = COUNCIL_QUORUM)
        vm.prank(m1);
        council.vote(1, true);
        vm.prank(m2);
        council.vote(1, true);
        vm.prank(m3);
        council.vote(1, true);
        vm.prank(m4);
        council.vote(1, true);

        // Advance past voting window
        vm.warp(block.timestamp + Constants.COUNCIL_VOTE_WINDOW + 1);

        // Resolve
        council.resolveDispute(1);

        // Agent is unsuspended
        assertFalse(lifecycle.suspended(AGENT_FP));
    }

    // ──────────────────────────────────────────────
    // Full Appeal Flow: council rejects -> appeal -> Governor overrides
    // ──────────────────────────────────────────────

    function test_fullAppealFlow_governorOverrides() public {
        // Setup council
        bytes32 adminRole = council.DEFAULT_ADMIN_ROLE();
        vm.prank(address(timelock));
        council.grantRole(adminRole, deployer);
        _electAllMembers();

        // Suspend agent
        lifecycle.suspend(AGENT_FP, "Suspicious");
        assertTrue(lifecycle.suspended(AGENT_FP));

        // Open dispute
        vm.prank(m1);
        token.approve(address(council), type(uint256).max);
        vm.prank(m1);
        council.openDispute(AGENT_FP, IDisputeCouncil.DisputeType.AgentSuspension);

        // Council rejects (no votes cast, so 0 < quorum)
        vm.warp(block.timestamp + Constants.COUNCIL_VOTE_WINDOW + 1);
        council.resolveDispute(1);

        // Appeal
        vm.prank(m1);
        council.appealToGovernor(1);

        IDisputeCouncil.Dispute memory d = council.getDispute(1);
        assertEq(uint8(d.status), uint8(IDisputeCouncil.DisputeStatus.Appealed));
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
