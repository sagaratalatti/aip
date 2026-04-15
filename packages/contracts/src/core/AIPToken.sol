// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ERC20Permit} from "@openzeppelin/contracts/token/ERC20/extensions/ERC20Permit.sol";
import {ERC20Votes} from "@openzeppelin/contracts/token/ERC20/extensions/ERC20Votes.sol";
import {Nonces} from "@openzeppelin/contracts/utils/Nonces.sol";

/// @title AIPToken
/// @notice ERC-20 governance token for AIP protocol governance
/// @dev Fixed supply, no mint after deployment. Uses ERC20Votes for on-chain voting power.
contract AIPToken is ERC20, ERC20Permit, ERC20Votes {
    uint256 public constant MAX_SUPPLY = 100_000_000e18;

    /// @param initialHolder Address that receives the full initial supply
    constructor(address initialHolder) ERC20("AIP Token", "AIP") ERC20Permit("AIP Token") {
        _mint(initialHolder, MAX_SUPPLY);
    }

    // --- Required overrides for ERC20 + ERC20Votes ---

    function _update(address from, address to, uint256 value) internal override(ERC20, ERC20Votes) {
        super._update(from, to, value);
    }

    function nonces(address owner) public view override(ERC20Permit, Nonces) returns (uint256) {
        return super.nonces(owner);
    }
}
