// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {TestSetup} from "../helpers/TestSetup.sol";
import {IAgentIdentity} from "../../src/interfaces/IAgentIdentity.sol";
import {Constants} from "../../src/utils/Constants.sol";
import {Errors} from "../../src/utils/Errors.sol";

/// @title AgentCreationFlow
/// @notice Full end-to-end integration test for the complete agent lifecycle
contract AgentCreationFlowTest is TestSetup {
    function test_fullAgentLifecycle() public {
        // === Step 1: Create an agent ===
        bytes32 fingerprint = _createDefaultAgent(alice);
        assertTrue(fingerprint != bytes32(0), "Fingerprint should be non-zero");

        // === Step 2: Verify NFT minted to correct owner ===
        uint256 tokenId = uint256(fingerprint);
        assertEq(agentRegistry.ownerOf(tokenId), alice, "NFT should be owned by alice");
        assertEq(agentRegistry.balanceOf(alice), 1, "Alice should have 1 NFT");

        // === Step 3: Verify fingerprint stored in AgentIdentity ===
        assertTrue(agentIdentity.agentExists(fingerprint), "Agent should exist in identity store");
        IAgentIdentity.AgentData memory data = agentIdentity.getAgent(fingerprint);
        assertEq(data.fingerprint, fingerprint, "Stored fingerprint should match");
        assertEq(data.soulHash, DEFAULT_SOUL_HASH, "Soul hash should match");
        assertEq(data.identityHash, DEFAULT_IDENTITY_HASH, "Identity hash should match");

        // === Step 4: Verify agent state is Active ===
        assertEq(data.state, Constants.STATE_ACTIVE, "Initial state should be Active");

        // === Step 5: Create a second agent and log an interaction ===
        bytes32 fp2 = _createAgentWithSalt(bob, keccak256("salt2"));

        // Grant test contract REGISTRY_ROLE on activity so we can log
        agentActivity.grantRole(Constants.REGISTRY_ROLE, address(this));
        agentActivity.logInteraction(fingerprint, fp2, keccak256("hello"));

        // === Step 6: Verify activity count incremented ===
        assertEq(agentActivity.getInteractionCount(fingerprint), 1, "Interaction count should be 1");
        assertEq(agentActivity.getInteractionCount(fp2), 1, "Second agent count should be 1");
        assertTrue(agentActivity.getLastActivity(fingerprint) > 0, "Last activity should be set");

        // === Step 7: Update reputation score ===
        vm.startPrank(oracle);
        agentReputation.updateScore(fingerprint, 0, 800); // taskSuccess = 800
        agentReputation.updateScore(fingerprint, 1, 600); // interaction = 600
        agentReputation.updateScore(fingerprint, 2, 700); // trustGraph = 700
        agentReputation.updateScore(fingerprint, 3, 500); // age = 500
        agentReputation.updateScore(fingerprint, 4, 900); // kyc = 900
        agentReputation.updateScore(fingerprint, 5, 950); // fraudAbsence = 950
        vm.stopPrank();

        // === Step 8: Verify score stored correctly ===
        uint256 score = agentReputation.getScore(fingerprint);
        assertTrue(score > 0, "Score should be greater than 0");
        assertTrue(score <= 1000, "Score should be at most 1000");

        // Expected: 800*0.30 + 600*0.15 + 700*0.20 + 500*0.10 + 900*0.15 + 950*0.10
        // = 240 + 90 + 140 + 50 + 135 + 95 = 750
        assertEq(score, 750, "Weighted score should equal 750");

        // === Step 9: Check decayed score (no decay yet) ===
        uint256 decayedScore = agentReputation.getDecayedScore(fingerprint);
        assertEq(decayedScore, score, "No decay should have occurred yet");

        // Fast forward 30 days and check decay
        vm.warp(block.timestamp + 30 days);
        decayedScore = agentReputation.getDecayedScore(fingerprint);
        assertTrue(decayedScore < score, "Score should have decayed after 30 days");

        // === Step 10: Deactivate agent ===
        vm.prank(keeper);
        agentLifecycle.deactivate(fingerprint, "inactivity timeout");
        assertEq(agentLifecycle.getState(fingerprint), Constants.STATE_INACTIVE, "State should be Inactive");

        // === Step 11: Reactivate agent ===
        vm.prank(alice);
        agentLifecycle.reactivate(fingerprint);
        assertEq(agentLifecycle.getState(fingerprint), Constants.STATE_ACTIVE, "State should be Active again");

        // === Step 12: Suspend agent ===
        vm.prank(guardian);
        agentLifecycle.suspend(fingerprint, "suspicious activity");
        assertEq(agentLifecycle.getState(fingerprint), Constants.STATE_SUSPENDED, "State should be Suspended");

        // === Step 13: Unsuspend agent ===
        vm.prank(governance);
        agentLifecycle.unsuspend(fingerprint);
        assertEq(agentLifecycle.getState(fingerprint), Constants.STATE_ACTIVE, "State should be Active after unsuspend");

        // === Step 14: Kill agent (terminal) ===
        vm.prank(alice);
        agentLifecycle.kill(fingerprint, "end of life");
        assertEq(agentLifecycle.getState(fingerprint), Constants.STATE_DEAD, "State should be Dead");

        // === Step 15: Verify Dead is terminal ===
        vm.prank(keeper);
        vm.expectRevert();
        agentLifecycle.deactivate(fingerprint, "already dead");
    }

    function test_multipleAgentsPerOwner() public {
        bytes32 fp1 = _createAgentWithSalt(alice, keccak256("agent1"));
        bytes32 fp2 = _createAgentWithSalt(alice, keccak256("agent2"));
        bytes32 fp3 = _createAgentWithSalt(alice, keccak256("agent3"));

        bytes32[] memory agents = agentRegistry.getAgentsByOwner(alice);
        assertEq(agents.length, 3, "Alice should have 3 agents");
        assertEq(agents[0], fp1);
        assertEq(agents[1], fp2);
        assertEq(agents[2], fp3);
    }

    function test_disputeAndLifecycle() public {
        bytes32 fingerprint2 = _createDefaultAgent(alice);

        // File a dispute
        vm.prank(bob);
        agentLifecycle.fileDispute(fingerprint2, "ipfs://QmDispute");

        // Guardian can still suspend while dispute is pending
        vm.prank(guardian);
        agentLifecycle.suspend(fingerprint2, "pending dispute");

        assertEq(agentLifecycle.getState(fingerprint2), Constants.STATE_SUSPENDED);
    }

    function test_metadataUpdateByOwner() public {
        bytes32 fp = _createDefaultAgent(alice);

        string memory newURI = "ipfs://QmUpdatedMetadata";
        vm.prank(alice);
        agentRegistry.setMetadataURI(fp, newURI);

        IAgentIdentity.AgentData memory data = agentRegistry.getAgent(fp);
        assertEq(keccak256(bytes(data.metadataURI)), keccak256(bytes(newURI)));
    }
}
