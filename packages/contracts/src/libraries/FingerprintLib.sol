// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Errors} from "../utils/Errors.sol";

/// @title FingerprintLib
/// @notice Pure library for generating and validating agent fingerprints
library FingerprintLib {
    /// @notice Generate a unique fingerprint for an agent
    /// @param soulHash Hash of the agent's soul (core personality/purpose)
    /// @param identityHash Hash of the agent's identity parameters
    /// @param modelConfig Hash of the model configuration
    /// @param ownerDID Decentralized Identifier of the owner
    /// @param salt Random salt for uniqueness
    /// @return The generated fingerprint
    function generate(
        bytes32 soulHash,
        bytes32 identityHash,
        bytes32 modelConfig,
        string memory ownerDID,
        bytes32 salt
    ) internal view returns (bytes32) {
        return keccak256(abi.encodePacked(soulHash, identityHash, modelConfig, ownerDID, block.timestamp, salt));
    }

    /// @notice Validate that all fingerprint inputs are non-zero
    /// @param soulHash Hash of the agent's soul
    /// @param identityHash Hash of the agent's identity parameters
    /// @param modelConfig Hash of the model configuration
    /// @param ownerDID Decentralized Identifier of the owner
    /// @param salt Random salt for uniqueness
    function validateInputs(
        bytes32 soulHash,
        bytes32 identityHash,
        bytes32 modelConfig,
        string memory ownerDID,
        bytes32 salt
    ) internal pure {
        if (soulHash == bytes32(0)) revert Errors.InvalidSoulHash();
        if (identityHash == bytes32(0)) revert Errors.InvalidIdentityHash();
        if (modelConfig == bytes32(0)) revert Errors.InvalidModelConfig();
        if (bytes(ownerDID).length == 0) revert Errors.InvalidDID();
        if (salt == bytes32(0)) revert Errors.InvalidSalt();
    }
}
