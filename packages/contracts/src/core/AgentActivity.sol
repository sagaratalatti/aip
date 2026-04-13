// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {IAgentActivity} from "../interfaces/IAgentActivity.sol";
import {IAgentIdentity} from "../interfaces/IAgentIdentity.sol";
import {Constants} from "../utils/Constants.sol";
import {Errors} from "../utils/Errors.sol";
import {Events} from "../utils/Events.sol";

/// @title AgentActivity
/// @notice Tracks agent interactions and authentication events
contract AgentActivity is IAgentActivity, AccessControl {
    /// @notice Reference to the AgentIdentity contract
    IAgentIdentity public agentIdentity;

    /// @notice Last activity timestamp per agent
    mapping(bytes32 => uint256) public lastActivityTimestamp;

    /// @notice Interaction count per agent
    mapping(bytes32 => uint256) public interactionCountMap;

    constructor(address _agentIdentity) {
        if (_agentIdentity == address(0)) revert Errors.ZeroAddress();
        agentIdentity = IAgentIdentity(_agentIdentity);
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
        _grantRole(Constants.REGISTRY_ROLE, msg.sender);
    }

    /// @inheritdoc IAgentActivity
    function logInteraction(bytes32 fromAgent, bytes32 toAgent, bytes32 interactionHash)
        external
        onlyRole(Constants.REGISTRY_ROLE)
    {
        if (!agentIdentity.agentExists(fromAgent)) revert Errors.AgentNotFound(fromAgent);
        if (!agentIdentity.agentExists(toAgent)) revert Errors.AgentNotFound(toAgent);

        lastActivityTimestamp[fromAgent] = block.timestamp;
        lastActivityTimestamp[toAgent] = block.timestamp;

        interactionCountMap[fromAgent]++;
        interactionCountMap[toAgent]++;

        emit Events.AgentInteraction(fromAgent, toAgent, interactionHash, block.timestamp);
    }

    /// @inheritdoc IAgentActivity
    function logAuthentication(bytes32 agent, string calldata serviceDID, string calldata scope)
        external
        onlyRole(Constants.REGISTRY_ROLE)
    {
        if (!agentIdentity.agentExists(agent)) revert Errors.AgentNotFound(agent);

        lastActivityTimestamp[agent] = block.timestamp;

        emit Events.AgentAuthentication(agent, serviceDID, scope, block.timestamp);
    }

    /// @inheritdoc IAgentActivity
    function logSpawning(bytes32 parentAgent, bytes32 childAgent, bytes32 configHash)
        external
        onlyRole(Constants.REGISTRY_ROLE)
    {
        if (!agentIdentity.agentExists(parentAgent)) revert Errors.AgentNotFound(parentAgent);
        if (!agentIdentity.agentExists(childAgent)) revert Errors.AgentNotFound(childAgent);

        lastActivityTimestamp[parentAgent] = block.timestamp;
        lastActivityTimestamp[childAgent] = block.timestamp;

        interactionCountMap[parentAgent]++;
        interactionCountMap[childAgent]++;

        emit Events.AgentSpawned(parentAgent, childAgent, configHash, block.timestamp);
    }

    /// @inheritdoc IAgentActivity
    function getLastActivity(bytes32 fingerprint) external view returns (uint256 timestamp) {
        return lastActivityTimestamp[fingerprint];
    }

    /// @inheritdoc IAgentActivity
    function getInteractionCount(bytes32 fingerprint) external view returns (uint256 count) {
        return interactionCountMap[fingerprint];
    }
}
