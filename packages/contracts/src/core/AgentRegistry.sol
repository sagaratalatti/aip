// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {SoulboundERC721} from "../extensions/SoulboundERC721.sol";
import {IAgentRegistry} from "../interfaces/IAgentRegistry.sol";
import {IAgentIdentity} from "../interfaces/IAgentIdentity.sol";
import {IAgentActivity} from "../interfaces/IAgentActivity.sol";
import {FingerprintLib} from "../libraries/FingerprintLib.sol";
import {DIDValidator} from "../libraries/DIDValidator.sol";
import {Constants} from "../utils/Constants.sol";
import {Errors} from "../utils/Errors.sol";
import {Events} from "../utils/Events.sol";

/// @title AgentRegistry
/// @notice Main entry point for creating and managing AI agent identities
/// @dev Extends SoulboundERC721 to mint non-transferable NFTs representing agents
contract AgentRegistry is SoulboundERC721, IAgentRegistry {
    /// @notice Reference to the AgentIdentity contract
    IAgentIdentity public agentIdentity;

    /// @notice Reference to the AgentActivity contract
    IAgentActivity public agentActivity;

    /// @notice ERC-6551 registry address
    address public erc6551Registry;

    /// @notice ERC-6551 account implementation address
    address public erc6551Implementation;

    constructor(
        address _agentIdentity,
        address _agentActivity,
        address _erc6551Registry,
        address _erc6551Implementation
    ) ERC721("AIP Agent Identity", "AIP-AGENT") {
        if (_agentIdentity == address(0)) revert Errors.ZeroAddress();
        if (_agentActivity == address(0)) revert Errors.ZeroAddress();

        agentIdentity = IAgentIdentity(_agentIdentity);
        agentActivity = IAgentActivity(_agentActivity);
        erc6551Registry = _erc6551Registry;
        erc6551Implementation = _erc6551Implementation;

        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
        _grantRole(Constants.GOVERNANCE_ROLE, msg.sender);
    }

    /// @inheritdoc IAgentRegistry
    function createAgent(
        bytes32 soulHash,
        bytes32 identityHash,
        bytes32 modelConfig,
        string calldata ownerDID,
        bytes32 salt,
        string calldata metadataURI
    ) external whenNotPaused onlyRole(Constants.REGISTRAR_ROLE) returns (bytes32 fingerprint) {
        // Validate inputs
        FingerprintLib.validateInputs(soulHash, identityHash, modelConfig, ownerDID, salt);
        DIDValidator.validate(ownerDID);

        // Generate fingerprint
        fingerprint = FingerprintLib.generate(soulHash, identityHash, modelConfig, ownerDID, salt);

        // Mint NFT (tokenId = uint256(fingerprint))
        uint256 tokenId = uint256(fingerprint);
        _mint(msg.sender, tokenId);

        // Compute TBA address (deterministic)
        address tbaAddress = _computeTBAAddress(tokenId);

        // Store fingerprint data in AgentIdentity
        agentIdentity.storeFingerprint(fingerprint, soulHash, identityHash, modelConfig, ownerDID, tbaAddress, metadataURI);

        emit Events.AgentCreated(fingerprint, msg.sender, ownerDID, tbaAddress, tokenId);
    }

    /// @inheritdoc IAgentRegistry
    function createAgentFor(
        address recipient,
        bytes32 soulHash,
        bytes32 identityHash,
        bytes32 modelConfig,
        string calldata ownerDID,
        bytes32 salt,
        string calldata metadataURI
    ) external whenNotPaused onlyRole(Constants.REGISTRAR_ROLE) returns (bytes32 fingerprint) {
        if (recipient == address(0)) revert Errors.ZeroAddress();

        // Validate inputs
        FingerprintLib.validateInputs(soulHash, identityHash, modelConfig, ownerDID, salt);
        DIDValidator.validate(ownerDID);

        // Generate fingerprint
        fingerprint = FingerprintLib.generate(soulHash, identityHash, modelConfig, ownerDID, salt);

        // Mint NFT to the recipient (operator) — not msg.sender
        uint256 tokenId = uint256(fingerprint);
        _mint(recipient, tokenId);

        // Compute TBA address
        address tbaAddress = _computeTBAAddress(tokenId);

        // Store fingerprint data
        agentIdentity.storeFingerprint(fingerprint, soulHash, identityHash, modelConfig, ownerDID, tbaAddress, metadataURI);

        emit Events.AgentCreated(fingerprint, recipient, ownerDID, tbaAddress, tokenId);
    }

    /// @inheritdoc IAgentRegistry
    function getAgent(bytes32 fingerprint) external view returns (IAgentIdentity.AgentData memory data) {
        return agentIdentity.getAgent(fingerprint);
    }

    /// @inheritdoc IAgentRegistry
    function agentExists(bytes32 fingerprint) external view returns (bool) {
        return agentIdentity.agentExists(fingerprint);
    }

    /// @inheritdoc IAgentRegistry
    function getAgentsByOwner(address owner) external view returns (bytes32[] memory fingerprints) {
        uint256 balance = balanceOf(owner);
        fingerprints = new bytes32[](balance);

        for (uint256 i = 0; i < balance;) {
            uint256 tokenId = tokenOfOwnerByIndex(owner, i);
            fingerprints[i] = bytes32(tokenId);
            unchecked {
                ++i;
            }
        }
    }

    /// @inheritdoc IAgentRegistry
    function setMetadataURI(bytes32 fingerprint, string calldata newURI) external {
        uint256 tokenId = uint256(fingerprint);
        if (ownerOf(tokenId) != msg.sender) revert Errors.UnauthorizedCaller();

        agentIdentity.setMetadataURI(fingerprint, newURI);

        emit Events.AgentMetadataUpdated(fingerprint, newURI);
    }

    /// @notice Pause the registry
    function pause() external onlyRole(Constants.GOVERNANCE_ROLE) {
        _pause();
    }

    /// @notice Unpause the registry
    function unpause() external onlyRole(Constants.GOVERNANCE_ROLE) {
        _unpause();
    }

    /// @dev Compute the deterministic TBA address
    /// @param tokenId The NFT token ID
    /// @return The computed TBA address
    function _computeTBAAddress(uint256 tokenId) internal view returns (address) {
        if (erc6551Registry == address(0) || erc6551Implementation == address(0)) {
            // If no ERC-6551 registry configured, return deterministic address from params
            return address(
                uint160(
                    uint256(
                        keccak256(
                            abi.encodePacked(erc6551Implementation, bytes32(0), block.chainid, address(this), tokenId)
                        )
                    )
                )
            );
        }

        // Use ERC-6551 registry's account() function to compute deterministic address
        (bool success, bytes memory result) = erc6551Registry.staticcall(
            abi.encodeWithSignature(
                "account(address,bytes32,uint256,address,uint256)",
                erc6551Implementation,
                bytes32(0),
                block.chainid,
                address(this),
                tokenId
            )
        );

        if (success && result.length == 32) {
            return abi.decode(result, (address));
        }

        // Fallback: deterministic address
        return address(
            uint160(
                uint256(
                    keccak256(
                        abi.encodePacked(erc6551Implementation, bytes32(0), block.chainid, address(this), tokenId)
                    )
                )
            )
        );
    }

    /// @notice Override supportsInterface for multiple inheritance
    function supportsInterface(bytes4 interfaceId) public view override(SoulboundERC721) returns (bool) {
        return super.supportsInterface(interfaceId);
    }
}
