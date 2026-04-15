// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IVotes} from "@openzeppelin/contracts/governance/utils/IVotes.sol";

/// @title IAIPToken
/// @notice Interface for the AIP governance token
interface IAIPToken is IERC20, IVotes {
    /// @notice Returns the maximum supply cap
    /// @return The max supply in wei
    function MAX_SUPPLY() external view returns (uint256);
}
