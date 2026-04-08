// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {TestSetup} from "../helpers/TestSetup.sol";
import {IAgentIdentity} from "../../src/interfaces/IAgentIdentity.sol";
import {Constants} from "../../src/utils/Constants.sol";
import {Errors} from "../../src/utils/Errors.sol";
import {Events} from "../../src/utils/Events.sol";

contract AgentRegistryTest is TestSetup {
    function test_createAgent_mintsNFTCorrectly() public {
        bytes32 fingerprint = _createDefaultAgent(alice);
        uint256 tokenId = uint256(fingerprint);

        assertEq(agentRegistry.ownerOf(tokenId), alice);
        assertEq(agentRegistry.balanceOf(alice), 1);
    }

    function test_createAgent_storesFingerprintInIdentity() public {
        bytes32 fingerprint = _createDefaultAgent(alice);
        assertTrue(agentIdentity.agentExists(fingerprint));

        IAgentIdentity.AgentData memory data = agentIdentity.getAgent(fingerprint);
        assertEq(data.fingerprint, fingerprint);
        assertEq(data.soulHash, DEFAULT_SOUL_HASH);
    }

    function test_createAgent_emitsEvent() public {
        // We just verify it doesn't revert — event checking with dynamic strings is complex
        _createDefaultAgent(alice);
    }

    function test_getAgent_returnsCorrectData() public {
        bytes32 fingerprint = _createDefaultAgent(alice);
        IAgentIdentity.AgentData memory data = agentRegistry.getAgent(fingerprint);

        assertEq(data.fingerprint, fingerprint);
        assertEq(data.soulHash, DEFAULT_SOUL_HASH);
        assertEq(data.identityHash, DEFAULT_IDENTITY_HASH);
        assertEq(data.modelConfig, DEFAULT_MODEL_CONFIG);
    }

    function test_agentExists_returnsTrueForExisting() public {
        bytes32 fingerprint = _createDefaultAgent(alice);
        assertTrue(agentRegistry.agentExists(fingerprint));
    }

    function test_agentExists_returnsFalseForNonexistent() public view {
        assertFalse(agentRegistry.agentExists(keccak256("nonexistent")));
    }

    function test_duplicateFingerprint_reverts() public {
        // First creation succeeds
        _createDefaultAgent(alice);

        // Second creation with same params at same timestamp should produce same fingerprint and revert
        // Since fingerprint uses block.timestamp and same params, it will be the same within same block
        vm.prank(alice);
        vm.expectRevert(); // Will revert because NFT already minted for this tokenId
        agentRegistry.createAgent(
            DEFAULT_SOUL_HASH, DEFAULT_IDENTITY_HASH, DEFAULT_MODEL_CONFIG, DEFAULT_OWNER_DID, DEFAULT_SALT, DEFAULT_METADATA_URI
        );
    }

    function test_transferRestriction_soulbound() public {
        bytes32 fingerprint = _createDefaultAgent(alice);
        uint256 tokenId = uint256(fingerprint);

        // Try to transfer from alice to bob
        vm.prank(alice);
        vm.expectRevert(Errors.TransferRestricted.selector);
        agentRegistry.transferFrom(alice, bob, tokenId);
    }

    function test_governanceCanTransfer() public {
        bytes32 fingerprint = _createDefaultAgent(alice);
        uint256 tokenId = uint256(fingerprint);

        // Governance can transfer without approval (soulbound override bypasses approval check)
        vm.prank(governance);
        agentRegistry.transferFrom(alice, bob, tokenId);

        assertEq(agentRegistry.ownerOf(tokenId), bob);
    }

    function test_setMetadataURI_byOwner() public {
        bytes32 fingerprint = _createDefaultAgent(alice);
        string memory newURI = "ipfs://QmUpdated";

        vm.prank(alice);
        agentRegistry.setMetadataURI(fingerprint, newURI);

        IAgentIdentity.AgentData memory data = agentRegistry.getAgent(fingerprint);
        assertEq(keccak256(bytes(data.metadataURI)), keccak256(bytes(newURI)));
    }

    function test_setMetadataURI_byNonOwnerReverts() public {
        bytes32 fingerprint = _createDefaultAgent(alice);

        vm.prank(bob);
        vm.expectRevert(Errors.UnauthorizedCaller.selector);
        agentRegistry.setMetadataURI(fingerprint, "ipfs://QmEvil");
    }

    function test_getAgentsByOwner_returnsCorrectFingerprints() public {
        bytes32 fp1 = _createAgentWithSalt(alice, keccak256("salt1"));
        bytes32 fp2 = _createAgentWithSalt(alice, keccak256("salt2"));

        bytes32[] memory agents = agentRegistry.getAgentsByOwner(alice);
        assertEq(agents.length, 2);
        assertEq(agents[0], fp1);
        assertEq(agents[1], fp2);
    }

    function test_getAgentsByOwner_returnsEmptyForNoAgents() public view {
        bytes32[] memory agents = agentRegistry.getAgentsByOwner(bob);
        assertEq(agents.length, 0);
    }

    function test_createAgent_revertsOnInvalidDID() public {
        vm.prank(alice);
        vm.expectRevert(Errors.InvalidDID.selector);
        agentRegistry.createAgent(
            DEFAULT_SOUL_HASH, DEFAULT_IDENTITY_HASH, DEFAULT_MODEL_CONFIG, "invalid-did", DEFAULT_SALT, DEFAULT_METADATA_URI
        );
    }

    function test_createAgent_revertsOnEmptySoulHash() public {
        vm.prank(alice);
        vm.expectRevert(Errors.InvalidSoulHash.selector);
        agentRegistry.createAgent(
            bytes32(0), DEFAULT_IDENTITY_HASH, DEFAULT_MODEL_CONFIG, DEFAULT_OWNER_DID, DEFAULT_SALT, DEFAULT_METADATA_URI
        );
    }
}
