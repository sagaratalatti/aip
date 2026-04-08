// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {IERC721} from "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import {IAgentLifecycle} from "../interfaces/IAgentLifecycle.sol";
import {IAgentIdentity} from "../interfaces/IAgentIdentity.sol";
import {IAgentActivity} from "../interfaces/IAgentActivity.sol";
import {Constants} from "../utils/Constants.sol";
import {Errors} from "../utils/Errors.sol";
import {Events} from "../utils/Events.sol";

/// @title AgentLifecycle
/// @notice Manages agent state transitions (Active, Inactive, Suspended, Dead)
contract AgentLifecycle is IAgentLifecycle, AccessControl, Pausable {
    /// @notice Reference to the AgentIdentity contract
    IAgentIdentity public agentIdentity;

    /// @notice Reference to the AgentActivity contract
    IAgentActivity public agentActivity;

    /// @notice Reference to the AgentRegistry (NFT contract) for ownership checks
    address public agentRegistry;

    /// @notice Configurable inactivity threshold
    uint256 public inactivityThreshold;

    /// @notice Dispute data per agent
    struct Dispute {
        address filer;
        string evidenceURI;
        uint256 filedAt;
        bool resolved;
    }

    /// @notice Mapping from fingerprint to dispute data
    mapping(bytes32 => Dispute) public disputes;

    constructor(address _agentIdentity, address _agentActivity) {
        if (_agentIdentity == address(0)) revert Errors.ZeroAddress();
        if (_agentActivity == address(0)) revert Errors.ZeroAddress();

        agentIdentity = IAgentIdentity(_agentIdentity);
        agentActivity = IAgentActivity(_agentActivity);
        inactivityThreshold = Constants.DEFAULT_INACTIVITY_THRESHOLD;

        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
    }

    /// @notice Set the agent registry address (must be called after registry is deployed)
    /// @param _agentRegistry The AgentRegistry contract address
    function setAgentRegistry(address _agentRegistry) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (_agentRegistry == address(0)) revert Errors.ZeroAddress();
        agentRegistry = _agentRegistry;
    }

    /// @notice Update the inactivity threshold
    /// @param newThreshold The new threshold in seconds
    function setInactivityThreshold(uint256 newThreshold) external onlyRole(Constants.GOVERNANCE_ROLE) {
        inactivityThreshold = newThreshold;
    }

    /// @inheritdoc IAgentLifecycle
    function getState(bytes32 fingerprint) external view returns (uint8 state) {
        IAgentIdentity.AgentData memory data = agentIdentity.getAgent(fingerprint);
        return data.state;
    }

    /// @inheritdoc IAgentLifecycle
    function deactivate(bytes32 fingerprint, string calldata reason)
        external
        onlyRole(Constants.KEEPER_ROLE)
        whenNotPaused
    {
        IAgentIdentity.AgentData memory data = agentIdentity.getAgent(fingerprint);
        _requireState(data, Constants.STATE_ACTIVE, Constants.STATE_INACTIVE);

        agentIdentity.setState(fingerprint, Constants.STATE_INACTIVE);

        emit Events.StateChanged(fingerprint, data.state, Constants.STATE_INACTIVE, reason);
    }

    /// @inheritdoc IAgentLifecycle
    function reactivate(bytes32 fingerprint) external whenNotPaused {
        _requireOwner(fingerprint);

        IAgentIdentity.AgentData memory data = agentIdentity.getAgent(fingerprint);
        _requireState(data, Constants.STATE_INACTIVE, Constants.STATE_ACTIVE);

        agentIdentity.setState(fingerprint, Constants.STATE_ACTIVE);

        emit Events.StateChanged(fingerprint, Constants.STATE_INACTIVE, Constants.STATE_ACTIVE, "Reactivated by owner");
    }

    /// @inheritdoc IAgentLifecycle
    function suspend(bytes32 fingerprint, string calldata reason)
        external
        onlyRole(Constants.GUARDIAN_ROLE)
        whenNotPaused
    {
        IAgentIdentity.AgentData memory data = agentIdentity.getAgent(fingerprint);
        if (data.state == Constants.STATE_DEAD) revert Errors.AgentDead(fingerprint);
        _requireState(data, data.state, Constants.STATE_SUSPENDED);

        agentIdentity.setState(fingerprint, Constants.STATE_SUSPENDED);

        emit Events.StateChanged(fingerprint, data.state, Constants.STATE_SUSPENDED, reason);
    }

    /// @inheritdoc IAgentLifecycle
    function unsuspend(bytes32 fingerprint) external onlyRole(Constants.GOVERNANCE_ROLE) whenNotPaused {
        IAgentIdentity.AgentData memory data = agentIdentity.getAgent(fingerprint);
        _requireState(data, Constants.STATE_SUSPENDED, Constants.STATE_ACTIVE);

        agentIdentity.setState(fingerprint, Constants.STATE_ACTIVE);

        emit Events.StateChanged(
            fingerprint, Constants.STATE_SUSPENDED, Constants.STATE_ACTIVE, "Unsuspended by governance"
        );
    }

    /// @inheritdoc IAgentLifecycle
    function kill(bytes32 fingerprint, string calldata reason) external whenNotPaused {
        // Only owner or governance can kill
        bool isOwner = _isOwner(fingerprint);
        bool isGovernance = hasRole(Constants.GOVERNANCE_ROLE, msg.sender);

        if (!isOwner && !isGovernance) revert Errors.UnauthorizedCaller();

        IAgentIdentity.AgentData memory data = agentIdentity.getAgent(fingerprint);
        if (data.state == Constants.STATE_DEAD) revert Errors.AgentDead(fingerprint);

        agentIdentity.setState(fingerprint, Constants.STATE_DEAD);

        emit Events.StateChanged(fingerprint, data.state, Constants.STATE_DEAD, reason);
    }

    /// @inheritdoc IAgentLifecycle
    function fileDispute(bytes32 fingerprint, string calldata evidenceURI) external whenNotPaused {
        if (!agentIdentity.agentExists(fingerprint)) revert Errors.AgentNotFound(fingerprint);

        // Check if there's already an unresolved dispute
        if (disputes[fingerprint].filedAt != 0 && !disputes[fingerprint].resolved) {
            revert Errors.DisputeAlreadyFiled(fingerprint);
        }

        disputes[fingerprint] =
            Dispute({filer: msg.sender, evidenceURI: evidenceURI, filedAt: block.timestamp, resolved: false});

        emit Events.DisputeFiled(fingerprint, msg.sender, evidenceURI);
    }

    /// @dev Check if msg.sender is the NFT owner for the given fingerprint
    function _isOwner(bytes32 fingerprint) internal view returns (bool) {
        if (agentRegistry == address(0)) return false;
        uint256 tokenId = uint256(fingerprint);
        try IERC721(agentRegistry).ownerOf(tokenId) returns (address owner) {
            return owner == msg.sender;
        } catch {
            return false;
        }
    }

    /// @dev Require msg.sender to be the NFT owner
    function _requireOwner(bytes32 fingerprint) internal view {
        if (!_isOwner(fingerprint)) revert Errors.UnauthorizedCaller();
    }

    /// @dev Validate a state transition
    function _requireState(IAgentIdentity.AgentData memory data, uint8 fromState, uint8 toState) internal pure {
        if (data.state != fromState) {
            revert Errors.InvalidStateTransition(data.state, toState);
        }
        if (data.state == Constants.STATE_DEAD) {
            revert Errors.AgentDead(data.fingerprint);
        }
    }
}
