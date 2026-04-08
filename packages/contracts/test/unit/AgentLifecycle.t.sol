// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {TestSetup} from "../helpers/TestSetup.sol";
import {IAgentIdentity} from "../../src/interfaces/IAgentIdentity.sol";
import {Constants} from "../../src/utils/Constants.sol";
import {Errors} from "../../src/utils/Errors.sol";
import {Events} from "../../src/utils/Events.sol";

contract AgentLifecycleTest is TestSetup {
    bytes32 fingerprint;

    function setUp() public override {
        super.setUp();
        fingerprint = _createDefaultAgent(alice);
    }

    // === State Transition Tests ===

    function test_deactivate_changesStateToInactive() public {
        vm.prank(keeper);
        agentLifecycle.deactivate(fingerprint, "inactivity");

        assertEq(agentLifecycle.getState(fingerprint), Constants.STATE_INACTIVE);
    }

    function test_reactivate_changesStateToActive() public {
        // First deactivate
        vm.prank(keeper);
        agentLifecycle.deactivate(fingerprint, "inactivity");

        // Then reactivate as owner
        vm.prank(alice);
        agentLifecycle.reactivate(fingerprint);

        assertEq(agentLifecycle.getState(fingerprint), Constants.STATE_ACTIVE);
    }

    function test_suspend_changesStateToSuspended() public {
        vm.prank(guardian);
        agentLifecycle.suspend(fingerprint, "malicious behavior");

        assertEq(agentLifecycle.getState(fingerprint), Constants.STATE_SUSPENDED);
    }

    function test_unsuspend_changesStateToActive() public {
        // First suspend
        vm.prank(guardian);
        agentLifecycle.suspend(fingerprint, "malicious behavior");

        // Then unsuspend as governance
        vm.prank(governance);
        agentLifecycle.unsuspend(fingerprint);

        assertEq(agentLifecycle.getState(fingerprint), Constants.STATE_ACTIVE);
    }

    function test_kill_changesStateToDead() public {
        vm.prank(alice);
        agentLifecycle.kill(fingerprint, "owner decision");

        assertEq(agentLifecycle.getState(fingerprint), Constants.STATE_DEAD);
    }

    // === Access Control Tests ===

    function test_deactivate_onlyKeeper() public {
        vm.prank(alice);
        vm.expectRevert();
        agentLifecycle.deactivate(fingerprint, "unauthorized");
    }

    function test_reactivate_onlyOwner() public {
        // First deactivate
        vm.prank(keeper);
        agentLifecycle.deactivate(fingerprint, "inactivity");

        // Bob is not the owner
        vm.prank(bob);
        vm.expectRevert(Errors.UnauthorizedCaller.selector);
        agentLifecycle.reactivate(fingerprint);
    }

    function test_suspend_onlyGuardian() public {
        vm.prank(alice);
        vm.expectRevert();
        agentLifecycle.suspend(fingerprint, "unauthorized");
    }

    function test_unsuspend_onlyGovernance() public {
        // First suspend
        vm.prank(guardian);
        agentLifecycle.suspend(fingerprint, "malicious behavior");

        // Keeper cannot unsuspend
        vm.prank(keeper);
        vm.expectRevert();
        agentLifecycle.unsuspend(fingerprint);
    }

    function test_kill_byOwner() public {
        vm.prank(alice);
        agentLifecycle.kill(fingerprint, "owner decision");
        assertEq(agentLifecycle.getState(fingerprint), Constants.STATE_DEAD);
    }

    function test_kill_byGovernance() public {
        vm.prank(governance);
        agentLifecycle.kill(fingerprint, "governance decision");
        assertEq(agentLifecycle.getState(fingerprint), Constants.STATE_DEAD);
    }

    function test_kill_byUnauthorizedReverts() public {
        vm.prank(bob);
        vm.expectRevert(Errors.UnauthorizedCaller.selector);
        agentLifecycle.kill(fingerprint, "unauthorized");
    }

    // === Invalid Transition Tests ===

    function test_deadIsTerminal_cannotDeactivate() public {
        vm.prank(alice);
        agentLifecycle.kill(fingerprint, "owner decision");

        vm.prank(keeper);
        vm.expectRevert();
        agentLifecycle.deactivate(fingerprint, "already dead");
    }

    function test_deadIsTerminal_cannotReactivate() public {
        vm.prank(alice);
        agentLifecycle.kill(fingerprint, "owner decision");

        vm.prank(alice);
        vm.expectRevert();
        agentLifecycle.reactivate(fingerprint);
    }

    function test_deadIsTerminal_cannotSuspend() public {
        vm.prank(alice);
        agentLifecycle.kill(fingerprint, "owner decision");

        vm.prank(guardian);
        vm.expectRevert(abi.encodeWithSelector(Errors.AgentDead.selector, fingerprint));
        agentLifecycle.suspend(fingerprint, "already dead");
    }

    function test_deadIsTerminal_cannotKillAgain() public {
        vm.prank(alice);
        agentLifecycle.kill(fingerprint, "first kill");

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Errors.AgentDead.selector, fingerprint));
        agentLifecycle.kill(fingerprint, "second kill");
    }

    function test_cannotReactivateActiveAgent() public {
        // Agent is already active, reactivation from Active should fail
        vm.prank(alice);
        vm.expectRevert();
        agentLifecycle.reactivate(fingerprint);
    }

    function test_cannotUnsuspendActiveAgent() public {
        // Agent is active, not suspended
        vm.prank(governance);
        vm.expectRevert();
        agentLifecycle.unsuspend(fingerprint);
    }

    // === Dispute Tests ===

    function test_fileDispute_emitsEvent() public {
        string memory evidenceURI = "ipfs://QmEvidence";

        vm.prank(bob);
        vm.expectEmit(true, true, false, true);
        emit Events.DisputeFiled(fingerprint, bob, evidenceURI);
        agentLifecycle.fileDispute(fingerprint, evidenceURI);
    }

    function test_fileDispute_storesDisputeData() public {
        string memory evidenceURI = "ipfs://QmEvidence";
        vm.prank(bob);
        agentLifecycle.fileDispute(fingerprint, evidenceURI);

        (address filer,, uint256 filedAt, bool resolved) = agentLifecycle.disputes(fingerprint);
        assertEq(filer, bob);
        assertTrue(filedAt > 0);
        assertFalse(resolved);
    }

    function test_fileDispute_revertsForNonexistentAgent() public {
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(Errors.AgentNotFound.selector, keccak256("nonexistent")));
        agentLifecycle.fileDispute(keccak256("nonexistent"), "ipfs://QmEvidence");
    }

    function test_fileDispute_revertsIfAlreadyFiled() public {
        vm.prank(bob);
        agentLifecycle.fileDispute(fingerprint, "ipfs://QmEvidence1");

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Errors.DisputeAlreadyFiled.selector, fingerprint));
        agentLifecycle.fileDispute(fingerprint, "ipfs://QmEvidence2");
    }

    // === State Changed Event Tests ===

    function test_deactivate_emitsStateChanged() public {
        vm.prank(keeper);
        vm.expectEmit(true, false, false, true);
        emit Events.StateChanged(fingerprint, Constants.STATE_ACTIVE, Constants.STATE_INACTIVE, "inactivity");
        agentLifecycle.deactivate(fingerprint, "inactivity");
    }
}
