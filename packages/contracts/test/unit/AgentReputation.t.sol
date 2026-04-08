// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {TestSetup} from "../helpers/TestSetup.sol";
import {ReputationMath} from "../../src/libraries/ReputationMath.sol";
import {Constants} from "../../src/utils/Constants.sol";
import {Errors} from "../../src/utils/Errors.sol";
import {Events} from "../../src/utils/Events.sol";

contract AgentReputationTest is TestSetup {
    bytes32 fingerprint;

    function setUp() public override {
        super.setUp();
        fingerprint = _createDefaultAgent(alice);
    }

    function test_updateScore_storesCorrectValue() public {
        vm.prank(oracle);
        agentReputation.updateScore(fingerprint, 0, 500); // taskSuccess = 500

        assertEq(agentReputation.metricValues(fingerprint, 0), 500);
    }

    function test_updateScore_recomputesTotal() public {
        // Set all metrics to 1000 -> weighted sum should = 1000
        vm.startPrank(oracle);
        agentReputation.updateScore(fingerprint, 0, 1000); // taskSuccess
        agentReputation.updateScore(fingerprint, 1, 1000); // interactionVolume
        agentReputation.updateScore(fingerprint, 2, 1000); // trustGraph
        agentReputation.updateScore(fingerprint, 3, 1000); // age
        agentReputation.updateScore(fingerprint, 4, 1000); // kyc
        agentReputation.updateScore(fingerprint, 5, 1000); // fraudAbsence
        vm.stopPrank();

        uint256 score = agentReputation.getScore(fingerprint);
        assertEq(score, 1000);
    }

    function test_updateScore_partialMetrics() public {
        // Set only taskSuccess to 1000 (weight = 0.30)
        vm.prank(oracle);
        agentReputation.updateScore(fingerprint, 0, 1000);

        uint256 score = agentReputation.getScore(fingerprint);
        assertEq(score, 300); // 1000 * 0.30 = 300
    }

    function test_batchUpdate_processesAllEntries() public {
        bytes32 fp2 = _createAgentWithSalt(alice, keccak256("salt2"));

        bytes32[] memory fingerprints = new bytes32[](2);
        uint256[] memory metricIds = new uint256[](2);
        uint256[] memory values = new uint256[](2);

        fingerprints[0] = fingerprint;
        fingerprints[1] = fp2;
        metricIds[0] = 0;
        metricIds[1] = 0;
        values[0] = 800;
        values[1] = 600;

        vm.prank(oracle);
        agentReputation.batchUpdate(fingerprints, metricIds, values);

        assertEq(agentReputation.metricValues(fingerprint, 0), 800);
        assertEq(agentReputation.metricValues(fp2, 0), 600);
    }

    function test_getDecayedScore_appliesDecayCorrectly() public {
        // Set all metrics to max
        vm.startPrank(oracle);
        agentReputation.updateScore(fingerprint, 0, 1000);
        agentReputation.updateScore(fingerprint, 1, 1000);
        agentReputation.updateScore(fingerprint, 2, 1000);
        agentReputation.updateScore(fingerprint, 3, 1000);
        agentReputation.updateScore(fingerprint, 4, 1000);
        agentReputation.updateScore(fingerprint, 5, 1000);
        vm.stopPrank();

        // No decay at start
        uint256 rawScore = agentReputation.getScore(fingerprint);
        uint256 decayedScore = agentReputation.getDecayedScore(fingerprint);
        assertEq(rawScore, decayedScore);

        // Fast-forward 30 days
        vm.warp(block.timestamp + 30 days);
        decayedScore = agentReputation.getDecayedScore(fingerprint);
        assertTrue(decayedScore < rawScore, "Decayed score should be less after 30 days");
        assertTrue(decayedScore > 700, "30-day decay should leave ~74% of score");
    }

    function test_getDecayedScore_returnsZeroForUnscored() public view {
        bytes32 unscoredFp = keccak256("unscored");
        uint256 score = agentReputation.getDecayedScore(unscoredFp);
        assertEq(score, 0);
    }

    function test_updateScore_onlyOracleRole() public {
        vm.prank(alice);
        vm.expectRevert();
        agentReputation.updateScore(fingerprint, 0, 500);
    }

    function test_updateScore_cappedAtMaxScore() public {
        vm.prank(oracle);
        vm.expectRevert(abi.encodeWithSelector(Errors.ScoreOutOfRange.selector, 1500));
        agentReputation.updateScore(fingerprint, 0, 1500);
    }

    function test_updateScore_revertsOnInvalidMetricId() public {
        vm.prank(oracle);
        vm.expectRevert(abi.encodeWithSelector(Errors.InvalidMetricId.selector, 6));
        agentReputation.updateScore(fingerprint, 6, 500);
    }

    function test_updateScore_revertsForNonexistentAgent() public {
        vm.prank(oracle);
        vm.expectRevert(abi.encodeWithSelector(Errors.AgentNotFound.selector, keccak256("nonexistent")));
        agentReputation.updateScore(keccak256("nonexistent"), 0, 500);
    }

    function test_updateScore_emitsEvent() public {
        vm.prank(oracle);
        vm.expectEmit(true, false, false, true);
        emit Events.ScoreUpdated(fingerprint, 300, 0); // 1000 * 0.30 = 300
        agentReputation.updateScore(fingerprint, 0, 1000);
    }
}
