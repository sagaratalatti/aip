// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {TestSetup} from "../helpers/TestSetup.sol";
import {IAgentIdentity} from "../../src/interfaces/IAgentIdentity.sol";
import {Constants} from "../../src/utils/Constants.sol";
import {Errors} from "../../src/utils/Errors.sol";

contract AgentIdentityTest is TestSetup {
    bytes32 fingerprint;

    function setUp() public override {
        super.setUp();
        fingerprint = _createDefaultAgent(alice);
    }

    function test_storeFingerprint_storesDataCorrectly() public view {
        IAgentIdentity.AgentData memory data = agentIdentity.getAgent(fingerprint);
        assertEq(data.fingerprint, fingerprint);
        assertEq(data.soulHash, DEFAULT_SOUL_HASH);
        assertEq(data.identityHash, DEFAULT_IDENTITY_HASH);
        assertEq(data.modelConfig, DEFAULT_MODEL_CONFIG);
        assertEq(data.state, Constants.STATE_ACTIVE);
        assertEq(keccak256(bytes(data.ownerDID)), keccak256(bytes(DEFAULT_OWNER_DID)));
        assertEq(keccak256(bytes(data.metadataURI)), keccak256(bytes(DEFAULT_METADATA_URI)));
        assertTrue(data.createdAt > 0);
    }

    function test_storeFingerprint_onlyRegistryRole() public {
        // Try to store from non-registry address
        vm.prank(alice);
        vm.expectRevert();
        agentIdentity.storeFingerprint(
            keccak256("new"),
            DEFAULT_SOUL_HASH,
            DEFAULT_IDENTITY_HASH,
            DEFAULT_MODEL_CONFIG,
            DEFAULT_OWNER_DID,
            address(0x123),
            DEFAULT_METADATA_URI
        );
    }

    function test_verifyFingerprint_returnsCorrectResult() public view {
        (bool exists, IAgentIdentity.AgentData memory data) = agentIdentity.verifyFingerprint(fingerprint);
        assertTrue(exists);
        assertEq(data.fingerprint, fingerprint);
    }

    function test_verifyFingerprint_returnsFalseForNonexistent() public view {
        (bool exists,) = agentIdentity.verifyFingerprint(keccak256("nonexistent"));
        assertFalse(exists);
    }

    function test_resolveDID_returnsCorrectDID() public view {
        string memory did = agentIdentity.resolveDID(fingerprint);
        assertEq(keccak256(bytes(did)), keccak256(bytes(DEFAULT_OWNER_DID)));
    }

    function test_resolveDID_revertsForNonexistent() public {
        vm.expectRevert(abi.encodeWithSelector(Errors.AgentNotFound.selector, keccak256("nonexistent")));
        agentIdentity.resolveDID(keccak256("nonexistent"));
    }

    function test_getTBA_returnsCorrectAddress() public view {
        address tba = agentIdentity.getTBA(fingerprint);
        assertTrue(tba != address(0));
    }

    function test_getTBA_revertsForNonexistent() public {
        vm.expectRevert(abi.encodeWithSelector(Errors.AgentNotFound.selector, keccak256("nonexistent")));
        agentIdentity.getTBA(keccak256("nonexistent"));
    }

    function test_agentExists_returnsTrue() public view {
        assertTrue(agentIdentity.agentExists(fingerprint));
    }

    function test_agentExists_returnsFalse() public view {
        assertFalse(agentIdentity.agentExists(keccak256("nonexistent")));
    }

    function test_setMetadataURI_updatesURI() public {
        string memory newURI = "ipfs://QmNewTest456";
        vm.prank(alice);
        agentRegistry.setMetadataURI(fingerprint, newURI);

        IAgentIdentity.AgentData memory data = agentIdentity.getAgent(fingerprint);
        assertEq(keccak256(bytes(data.metadataURI)), keccak256(bytes(newURI)));
    }

    function test_setState_updatesState() public {
        // AgentLifecycle has REGISTRY_ROLE so it can set state
        vm.prank(keeper);
        agentLifecycle.deactivate(fingerprint, "test deactivation");

        IAgentIdentity.AgentData memory data = agentIdentity.getAgent(fingerprint);
        assertEq(data.state, Constants.STATE_INACTIVE);
    }
}
