// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {TestSetup} from "../helpers/TestSetup.sol";
import {Constants} from "../../src/utils/Constants.sol";

contract AgentRegistryRegistrarTest is TestSetup {
    function test_createAgent_revertsWithoutRegistrarRole() public {
        vm.prank(alice);
        vm.expectRevert();
        agentRegistry.createAgent(
            DEFAULT_SOUL_HASH, DEFAULT_IDENTITY_HASH, DEFAULT_MODEL_CONFIG,
            DEFAULT_OWNER_DID, DEFAULT_SALT, DEFAULT_METADATA_URI
        );
    }

    function test_createAgent_succeedsWithRegistrarRole() public {
        agentRegistry.grantRole(Constants.REGISTRAR_ROLE, alice);

        vm.prank(alice);
        bytes32 fingerprint = agentRegistry.createAgent(
            DEFAULT_SOUL_HASH, DEFAULT_IDENTITY_HASH, DEFAULT_MODEL_CONFIG,
            DEFAULT_OWNER_DID, DEFAULT_SALT, DEFAULT_METADATA_URI
        );

        assertTrue(agentIdentity.agentExists(fingerprint));
    }

    function test_createAgentFor_revertsWithoutRegistrarRole() public {
        vm.prank(alice);
        vm.expectRevert();
        agentRegistry.createAgentFor(
            bob, DEFAULT_SOUL_HASH, DEFAULT_IDENTITY_HASH, DEFAULT_MODEL_CONFIG,
            DEFAULT_OWNER_DID, DEFAULT_SALT, DEFAULT_METADATA_URI
        );
    }

    function test_createAgentFor_succeedsWithRegistrarRole() public {
        agentRegistry.grantRole(Constants.REGISTRAR_ROLE, alice);

        vm.prank(alice);
        bytes32 fingerprint = agentRegistry.createAgentFor(
            bob, DEFAULT_SOUL_HASH, DEFAULT_IDENTITY_HASH, DEFAULT_MODEL_CONFIG,
            DEFAULT_OWNER_DID, DEFAULT_SALT, DEFAULT_METADATA_URI
        );

        assertTrue(agentIdentity.agentExists(fingerprint));
    }
}
