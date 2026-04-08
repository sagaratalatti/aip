// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {FingerprintLib} from "../../src/libraries/FingerprintLib.sol";
import {DIDValidator} from "../../src/libraries/DIDValidator.sol";
import {Errors} from "../../src/utils/Errors.sol";

/// @dev Wrapper contract to make library calls external (needed for expectRevert)
contract LibWrapper {
    function validateInputs(
        bytes32 soulHash,
        bytes32 identityHash,
        bytes32 modelConfig,
        string memory ownerDID,
        bytes32 salt
    ) external pure {
        FingerprintLib.validateInputs(soulHash, identityHash, modelConfig, ownerDID, salt);
    }

    function didValidate(string memory did) external pure {
        DIDValidator.validate(did);
    }

    function didIsValid(string memory did) external pure returns (bool) {
        return DIDValidator.isValid(did);
    }
}

contract FingerprintLibTest is Test {
    bytes32 constant SOUL_HASH = keccak256("soul");
    bytes32 constant IDENTITY_HASH = keccak256("identity");
    bytes32 constant MODEL_CONFIG = keccak256("model");
    string constant OWNER_DID = "did:ethr:0x1234567890abcdef";
    bytes32 constant SALT_A = keccak256("saltA");
    bytes32 constant SALT_B = keccak256("saltB");

    LibWrapper wrapper;

    function setUp() public {
        wrapper = new LibWrapper();
    }

    function test_differentSaltsProduceDifferentFingerprints() public view {
        bytes32 fpA = FingerprintLib.generate(SOUL_HASH, IDENTITY_HASH, MODEL_CONFIG, OWNER_DID, SALT_A);
        bytes32 fpB = FingerprintLib.generate(SOUL_HASH, IDENTITY_HASH, MODEL_CONFIG, OWNER_DID, SALT_B);
        assertNotEq(fpA, fpB, "Same inputs with different salts should produce different fingerprints");
    }

    function test_fingerprintIs32Bytes() public view {
        bytes32 fp = FingerprintLib.generate(SOUL_HASH, IDENTITY_HASH, MODEL_CONFIG, OWNER_DID, SALT_A);
        assertEq(fp.length, 32, "Fingerprint should be 32 bytes");
    }

    function test_validateInputs_revertsOnEmptySoulHash() public {
        vm.expectRevert(Errors.InvalidSoulHash.selector);
        wrapper.validateInputs(bytes32(0), IDENTITY_HASH, MODEL_CONFIG, OWNER_DID, SALT_A);
    }

    function test_validateInputs_revertsOnEmptyIdentityHash() public {
        vm.expectRevert(Errors.InvalidIdentityHash.selector);
        wrapper.validateInputs(SOUL_HASH, bytes32(0), MODEL_CONFIG, OWNER_DID, SALT_A);
    }

    function test_validateInputs_revertsOnEmptyModelConfig() public {
        vm.expectRevert(Errors.InvalidModelConfig.selector);
        wrapper.validateInputs(SOUL_HASH, IDENTITY_HASH, bytes32(0), OWNER_DID, SALT_A);
    }

    function test_validateInputs_revertsOnEmptyDID() public {
        vm.expectRevert(Errors.InvalidDID.selector);
        wrapper.validateInputs(SOUL_HASH, IDENTITY_HASH, MODEL_CONFIG, "", SALT_A);
    }

    function test_validateInputs_revertsOnEmptySalt() public {
        vm.expectRevert(Errors.InvalidSalt.selector);
        wrapper.validateInputs(SOUL_HASH, IDENTITY_HASH, MODEL_CONFIG, OWNER_DID, bytes32(0));
    }

    function test_validateInputs_passesWithValidInputs() public view {
        // Should not revert — call directly (inlined)
        FingerprintLib.validateInputs(SOUL_HASH, IDENTITY_HASH, MODEL_CONFIG, OWNER_DID, SALT_A);
    }

    function test_DIDValidator_rejectsInvalidDID() public {
        vm.expectRevert(Errors.InvalidDID.selector);
        wrapper.didValidate("invalid-did");
    }

    function test_DIDValidator_rejectsTooShortDID() public {
        vm.expectRevert(Errors.InvalidDID.selector);
        wrapper.didValidate("did:e:x");
    }

    function test_DIDValidator_acceptsEthrDID() public view {
        assertTrue(wrapper.didIsValid("did:ethr:0x1234567890abcdef"));
    }

    function test_DIDValidator_acceptsKeyDID() public view {
        assertTrue(wrapper.didIsValid("did:key:z6MkTest1234567"));
    }

    function test_DIDValidator_rejectsUnknownMethod() public view {
        assertFalse(wrapper.didIsValid("did:web:example.com"));
    }
}
