// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {IAgentIdentity} from "../interfaces/IAgentIdentity.sol";
import {Constants} from "../utils/Constants.sol";
import {Errors} from "../utils/Errors.sol";

/// @title AgentIdentity
/// @notice Stores and manages agent identity data including fingerprints, DIDs, and TBA addresses
contract AgentIdentity is IAgentIdentity, AccessControl {
    /// @notice Mapping from fingerprint to agent data
    mapping(bytes32 => AgentData) private _agents;

    constructor() {
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
    }

    /// @inheritdoc IAgentIdentity
    function storeFingerprint(
        bytes32 fingerprint,
        bytes32 soulHash,
        bytes32 identityHash,
        bytes32 modelConfig,
        string calldata ownerDID,
        address tbaAddress,
        string calldata metadataURI
    ) external onlyRole(Constants.REGISTRY_ROLE) {
        if (_agents[fingerprint].createdAt != 0) {
            revert Errors.AgentAlreadyExists(fingerprint);
        }

        _agents[fingerprint] = AgentData({
            fingerprint: fingerprint,
            soulHash: soulHash,
            identityHash: identityHash,
            modelConfig: modelConfig,
            createdAt: uint64(block.timestamp),
            state: Constants.STATE_ACTIVE,
            tbaAddress: tbaAddress,
            ownerDID: ownerDID,
            metadataURI: metadataURI
        });
    }

    /// @inheritdoc IAgentIdentity
    function verifyFingerprint(bytes32 fingerprint) external view returns (bool exists, AgentData memory data) {
        data = _agents[fingerprint];
        exists = data.createdAt != 0;
    }

    /// @inheritdoc IAgentIdentity
    function resolveDID(bytes32 fingerprint) external view returns (string memory did) {
        _requireAgentExists(fingerprint);
        return _agents[fingerprint].ownerDID;
    }

    /// @inheritdoc IAgentIdentity
    function getTBA(bytes32 fingerprint) external view returns (address tba) {
        _requireAgentExists(fingerprint);
        return _agents[fingerprint].tbaAddress;
    }

    /// @inheritdoc IAgentIdentity
    function getAgent(bytes32 fingerprint) external view returns (AgentData memory data) {
        _requireAgentExists(fingerprint);
        return _agents[fingerprint];
    }

    /// @inheritdoc IAgentIdentity
    function agentExists(bytes32 fingerprint) external view returns (bool) {
        return _agents[fingerprint].createdAt != 0;
    }

    /// @inheritdoc IAgentIdentity
    function setMetadataURI(bytes32 fingerprint, string calldata newURI) external onlyRole(Constants.REGISTRY_ROLE) {
        _requireAgentExists(fingerprint);
        _agents[fingerprint].metadataURI = newURI;
    }

    /// @inheritdoc IAgentIdentity
    function setState(bytes32 fingerprint, uint8 newState) external onlyRole(Constants.REGISTRY_ROLE) {
        _requireAgentExists(fingerprint);
        _agents[fingerprint].state = newState;
    }

    /// @dev Revert if the agent does not exist
    function _requireAgentExists(bytes32 fingerprint) internal view {
        if (_agents[fingerprint].createdAt == 0) {
            revert Errors.AgentNotFound(fingerprint);
        }
    }
}
