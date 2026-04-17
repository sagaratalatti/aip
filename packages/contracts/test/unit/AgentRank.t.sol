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

    // ============================================================
    // Task 5: Endorsement Happy Path (6 tests)
    // ============================================================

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
        address carol = makeAddr("carol");
        vm.deal(carol, 10 ether);
        bytes32 carolAgent = _createAgentWithSalt(carol, keccak256("carol-salt"));

        vm.prank(alice);
        agentRank.endorse(aliceAgent, bobAgent);

        vm.prank(carol);
        agentRank.endorse(carolAgent, bobAgent);

        assertEq(agentRank.getIncomingEndorsementCount(bobAgent), 2);
    }

    // ============================================================
    // Task 6: Endorsement Reverts and Edge Cases (8 tests)
    // ============================================================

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
        for (uint256 i = 0; i < 20; i++) {
            address addr = makeAddr(string(abi.encodePacked("agent", i)));
            vm.deal(addr, 1 ether);
            bytes32 agent = _createAgentWithSalt(addr, keccak256(abi.encodePacked("salt", i)));

            vm.prank(alice);
            agentRank.endorse(aliceAgent, agent);
        }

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
        vm.expectRevert(abi.encodeWithSelector(Errors.AgentNotFound.selector, fakeAgent));
        agentRank.endorse(aliceAgent, fakeAgent);
    }

    function test_endorse_revertsForInactiveAgent() public {
        vm.prank(guardian);
        agentLifecycle.suspend(bobAgent, "test");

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

    // ============================================================
    // Task 7: Oracle Rank Commit (6 tests)
    // ============================================================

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

    function test_batchUpdateRanks_revertsOnLengthMismatch() public {
        bytes32[] memory fps = new bytes32[](2);
        fps[0] = aliceAgent;
        fps[1] = bobAgent;
        uint256[] memory ranks = new uint256[](1);
        ranks[0] = 500;

        vm.prank(oracle);
        vm.expectRevert(abi.encodeWithSelector(Errors.ArrayLengthMismatch.selector));
        agentRank.batchUpdateRanks(fps, ranks, 1);
    }

    // ============================================================
    // Task 8: Decayed Rank and Governance (7 tests)
    // ============================================================

    function test_getDecayedRank_returnsFullRankIfRecent() public {
        bytes32[] memory fps = new bytes32[](1);
        fps[0] = aliceAgent;
        uint256[] memory ranks = new uint256[](1);
        ranks[0] = 1000;

        vm.prank(oracle);
        agentRank.batchUpdateRanks(fps, ranks, 1);

        assertEq(agentRank.getDecayedRank(aliceAgent), 1000);
    }

    function test_getDecayedRank_decaysOver30Days() public {
        bytes32[] memory fps = new bytes32[](1);
        fps[0] = aliceAgent;
        uint256[] memory ranks = new uint256[](1);
        ranks[0] = 1000;

        vm.prank(oracle);
        agentRank.batchUpdateRanks(fps, ranks, 1);

        vm.warp(block.timestamp + 30 days);

        uint256 decayed = agentRank.getDecayedRank(aliceAgent);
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

        vm.warp(block.timestamp + 180 days);

        uint256 decayed = agentRank.getDecayedRank(aliceAgent);
        assertGt(decayed, 130);
        assertLt(decayed, 200);
    }

    function test_getDecayedRank_returnsZeroForUnrankedAgent() public view {
        assertEq(agentRank.getDecayedRank(aliceAgent), 0);
    }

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
}
