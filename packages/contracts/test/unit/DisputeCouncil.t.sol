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
        emit Events.DisputeOpened(
            1, alice, AGENT_FP, uint8(IDisputeCouncil.DisputeType.AgentSuspension), Constants.DISPUTE_BOND
        );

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
        council.electMember(m1, FP_M1);

        // Warp past term but before we open a dispute (so vote window will still be open)
        vm.warp(block.timestamp + Constants.COUNCIL_TERM_LENGTH + 1);

        // Open dispute after the term expires (vote window starts now)
        // Need remaining council members elected at this new timestamp
        council.electMember(m2, FP_M2);
        council.electMember(m3, FP_M3);
        council.electMember(m4, FP_M4);
        council.electMember(m5, FP_M5);
        council.electMember(m6, FP_M6);
        council.electMember(m7, FP_M7);

        _openAgentDispute(alice);

        // m1's term has expired but dispute voting window is still open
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

        uint256 openedAt = block.timestamp;

        vm.warp(block.timestamp + Constants.COUNCIL_VOTE_WINDOW + 1);
        council.resolveDispute(1);

        // Warp past the appeal window (measured from openedAt)
        vm.warp(openedAt + Constants.APPEAL_WINDOW + 1);

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Errors.AppealWindowExpired.selector, AGENT_FP));
        council.appealToGovernor(1);
    }

    // ──────────────────────────────────────────────
    // Emergency Suspension Tests
    // ──────────────────────────────────────────────

    function test_emergencySuspend_suspendsAgent() public {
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

        // m7 misses 3 disputes in a row — unrolled to avoid loop-related issues
        _openDisputeAndVoteWithout7(keccak256("dispute-0"), 1);
        _openDisputeAndVoteWithout7(keccak256("dispute-1"), 2);
        _openDisputeAndVoteWithout7(keccak256("dispute-2"), 3);

        // m7 should be removed after 3 missed disputes
        assertFalse(council.isActiveMember(m7));
        assertEq(council.getActiveCouncilCount(), 6);
    }

    function _openDisputeAndVoteWithout7(bytes32 subject, uint256 expectedId) internal {
        vm.prank(alice);
        council.openDispute(subject, IDisputeCouncil.DisputeType.AgentSuspension);

        // All members except m7 vote
        vm.prank(m1);
        council.vote(expectedId, true);
        vm.prank(m2);
        council.vote(expectedId, true);
        vm.prank(m3);
        council.vote(expectedId, true);
        vm.prank(m4);
        council.vote(expectedId, true);
        vm.prank(m5);
        council.vote(expectedId, false);
        vm.prank(m6);
        council.vote(expectedId, false);
        // m7 does NOT vote

        vm.warp(block.timestamp + Constants.COUNCIL_VOTE_WINDOW + 1);
        council.resolveDispute(expectedId);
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
