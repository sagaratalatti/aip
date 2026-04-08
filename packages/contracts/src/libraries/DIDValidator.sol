// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Errors} from "../utils/Errors.sol";

/// @title DIDValidator
/// @notice Library for validating Decentralized Identifier (DID) format
/// @dev Supports did:ethr: and did:key: methods
library DIDValidator {
    /// @notice Check if a DID string is valid
    /// @param did The DID string to validate
    /// @return True if the DID has a valid format
    function isValid(string memory did) internal pure returns (bool) {
        bytes memory b = bytes(did);
        if (b.length < 10) return false;
        // Check "did:" prefix
        if (b[0] != "d" || b[1] != "i" || b[2] != "d" || b[3] != ":") return false;
        // Check "ethr:" after "did:"
        if (b[4] == "e" && b[5] == "t" && b[6] == "h" && b[7] == "r" && b[8] == ":") return true;
        // Check "key:" after "did:"
        if (b[4] == "k" && b[5] == "e" && b[6] == "y" && b[7] == ":") return true;
        return false;
    }

    /// @notice Validate a DID string, reverting if invalid
    /// @param did The DID string to validate
    function validate(string memory did) internal pure {
        if (!isValid(did)) revert Errors.InvalidDID();
    }
}
