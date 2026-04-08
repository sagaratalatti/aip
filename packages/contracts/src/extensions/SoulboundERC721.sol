// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {ERC721Enumerable} from "@openzeppelin/contracts/token/ERC721/extensions/ERC721Enumerable.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {Constants} from "../utils/Constants.sol";
import {Errors} from "../utils/Errors.sol";

/// @title SoulboundERC721
/// @notice ERC-721 with soulbound (non-transferable) restriction
/// @dev Transfers are only allowed during mint (from == address(0)) or by governance role
abstract contract SoulboundERC721 is ERC721Enumerable, AccessControl, Pausable {
    /// @notice Override _update to enforce soulbound restriction
    /// @dev Transfers are only allowed during mint (from == address(0))
    ///      or by governance role (for dispute resolution)
    function _update(address to, uint256 tokenId, address auth) internal virtual override returns (address) {
        address from = _ownerOf(tokenId);

        // Allow minting (from == address(0)) and governance transfers
        if (from != address(0)) {
            if (!hasRole(Constants.GOVERNANCE_ROLE, _msgSender())) {
                revert Errors.TransferRestricted();
            }
            // Governance transfers bypass approval checks by passing address(0) as auth
            return super._update(to, tokenId, address(0));
        }

        return super._update(to, tokenId, auth);
    }

    /// @notice Resolve supportsInterface conflict between ERC721Enumerable and AccessControl
    function supportsInterface(bytes4 interfaceId)
        public
        view
        virtual
        override(ERC721Enumerable, AccessControl)
        returns (bool)
    {
        return super.supportsInterface(interfaceId);
    }
}
