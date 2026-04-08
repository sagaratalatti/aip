// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {TestSetup} from "../helpers/TestSetup.sol";
import {Constants} from "../../src/utils/Constants.sol";
import {Errors} from "../../src/utils/Errors.sol";
import {Events} from "../../src/utils/Events.sol";

contract AgentActivityTest is TestSetup {
    bytes32 fp1;
    bytes32 fp2;

    function setUp() public override {
        super.setUp();
        fp1 = _createAgentWithSalt(alice, keccak256("salt1"));
        fp2 = _createAgentWithSalt(bob, keccak256("salt2"));

        // Grant REGISTRY_ROLE to deployer so we can call logInteraction in tests
        agentActivity.grantRole(Constants.REGISTRY_ROLE, address(this));
    }

    function test_logInteraction_updatesCountsAndTimestamps() public {
        bytes32 interactionHash = keccak256("interaction1");

        agentActivity.logInteraction(fp1, fp2, interactionHash);

        assertEq(agentActivity.getInteractionCount(fp1), 1);
        assertEq(agentActivity.getInteractionCount(fp2), 1);
        assertEq(agentActivity.getLastActivity(fp1), block.timestamp);
        assertEq(agentActivity.getLastActivity(fp2), block.timestamp);
    }

    function test_logInteraction_emitsCorrectEvent() public {
        bytes32 interactionHash = keccak256("interaction1");

        vm.expectEmit(true, true, false, true);
        emit Events.AgentInteraction(fp1, fp2, interactionHash, block.timestamp);
        agentActivity.logInteraction(fp1, fp2, interactionHash);
    }

    function test_logInteraction_revertsForNonexistentFromAgent() public {
        bytes32 fakeAgent = keccak256("fake");
        vm.expectRevert(abi.encodeWithSelector(Errors.AgentNotFound.selector, fakeAgent));
        agentActivity.logInteraction(fakeAgent, fp2, keccak256("data"));
    }

    function test_logInteraction_revertsForNonexistentToAgent() public {
        bytes32 fakeAgent = keccak256("fake");
        vm.expectRevert(abi.encodeWithSelector(Errors.AgentNotFound.selector, fakeAgent));
        agentActivity.logInteraction(fp1, fakeAgent, keccak256("data"));
    }

    function test_logAuthentication_updatesLastActivity() public {
        agentActivity.logAuthentication(fp1, "did:ethr:service123", "read:profile");

        assertEq(agentActivity.getLastActivity(fp1), block.timestamp);
    }

    function test_logAuthentication_emitsEvent() public {
        vm.expectEmit(true, false, false, true);
        emit Events.AgentAuthentication(fp1, "did:ethr:service123", "read:profile", block.timestamp);
        agentActivity.logAuthentication(fp1, "did:ethr:service123", "read:profile");
    }

    function test_getLastActivity_returnsCorrectTimestamp() public {
        uint256 expectedTime = block.timestamp;
        agentActivity.logAuthentication(fp1, "did:ethr:service", "scope");
        assertEq(agentActivity.getLastActivity(fp1), expectedTime);
    }

    function test_getInteractionCount_returnsCorrectCount() public {
        agentActivity.logInteraction(fp1, fp2, keccak256("i1"));
        agentActivity.logInteraction(fp1, fp2, keccak256("i2"));
        agentActivity.logInteraction(fp1, fp2, keccak256("i3"));

        assertEq(agentActivity.getInteractionCount(fp1), 3);
        assertEq(agentActivity.getInteractionCount(fp2), 3);
    }

    function test_getInteractionCount_zeroByDefault() public view {
        assertEq(agentActivity.getInteractionCount(keccak256("untracked")), 0);
    }

    function test_getLastActivity_zeroByDefault() public view {
        assertEq(agentActivity.getLastActivity(keccak256("untracked")), 0);
    }

    function test_multipleInteractions_incrementCorrectly() public {
        agentActivity.logInteraction(fp1, fp2, keccak256("i1"));

        // Warp time forward
        vm.warp(block.timestamp + 1 hours);
        agentActivity.logInteraction(fp2, fp1, keccak256("i2"));

        assertEq(agentActivity.getInteractionCount(fp1), 2);
        assertEq(agentActivity.getInteractionCount(fp2), 2);
    }
}
