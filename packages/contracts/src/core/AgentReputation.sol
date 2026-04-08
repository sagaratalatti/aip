// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {IAgentReputation} from "../interfaces/IAgentReputation.sol";
import {IAgentIdentity} from "../interfaces/IAgentIdentity.sol";
import {ReputationMath} from "../libraries/ReputationMath.sol";
import {Constants} from "../utils/Constants.sol";
import {Errors} from "../utils/Errors.sol";
import {Events} from "../utils/Events.sol";

/// @title AgentReputation
/// @notice Manages reputation scores for agents with weighted metrics and time-based decay
contract AgentReputation is IAgentReputation, AccessControl {
    /// @notice Reference to the AgentIdentity contract
    IAgentIdentity public agentIdentity;

    /// @notice Aggregate reputation scores per agent
    mapping(bytes32 => uint256) public scores;

    /// @notice Individual metric values per agent (fingerprint => metricId => value)
    mapping(bytes32 => mapping(uint256 => uint256)) public metricValues;

    /// @notice Last score update timestamp per agent
    mapping(bytes32 => uint256) public lastUpdated;

    /// @notice Number of metrics tracked
    uint256 public constant NUM_METRICS = 6;

    constructor(address _agentIdentity) {
        if (_agentIdentity == address(0)) revert Errors.ZeroAddress();
        agentIdentity = IAgentIdentity(_agentIdentity);
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
    }

    /// @inheritdoc IAgentReputation
    function getScore(bytes32 fingerprint) external view returns (uint256 score) {
        return scores[fingerprint];
    }

    /// @inheritdoc IAgentReputation
    function updateScore(bytes32 fingerprint, uint256 metricId, uint256 value)
        external
        onlyRole(Constants.ORACLE_ROLE)
    {
        if (!agentIdentity.agentExists(fingerprint)) revert Errors.AgentNotFound(fingerprint);
        if (metricId >= NUM_METRICS) revert Errors.InvalidMetricId(metricId);
        if (value > Constants.MAX_SCORE) revert Errors.ScoreOutOfRange(value);

        metricValues[fingerprint][metricId] = value;
        _recomputeScore(fingerprint);
        lastUpdated[fingerprint] = block.timestamp;

        emit Events.ScoreUpdated(fingerprint, scores[fingerprint], metricId);
    }

    /// @inheritdoc IAgentReputation
    function batchUpdate(bytes32[] calldata fingerprints, uint256[] calldata metricIds, uint256[] calldata values)
        external
        onlyRole(Constants.ORACLE_ROLE)
    {
        uint256 len = fingerprints.length;
        if (len != metricIds.length || len != values.length) revert Errors.InvalidMetricId(0);

        for (uint256 i = 0; i < len;) {
            bytes32 fp = fingerprints[i];
            uint256 metricId = metricIds[i];
            uint256 value = values[i];

            if (!agentIdentity.agentExists(fp)) revert Errors.AgentNotFound(fp);
            if (metricId >= NUM_METRICS) revert Errors.InvalidMetricId(metricId);
            if (value > Constants.MAX_SCORE) revert Errors.ScoreOutOfRange(value);

            metricValues[fp][metricId] = value;
            _recomputeScore(fp);
            lastUpdated[fp] = block.timestamp;

            emit Events.ScoreUpdated(fp, scores[fp], metricId);

            unchecked {
                ++i;
            }
        }
    }

    /// @inheritdoc IAgentReputation
    function getDecayedScore(bytes32 fingerprint) external view returns (uint256 score) {
        uint256 rawScore = scores[fingerprint];
        uint256 lastUpdate = lastUpdated[fingerprint];

        if (lastUpdate == 0 || rawScore == 0) return 0;

        uint256 elapsed = block.timestamp - lastUpdate;
        uint256 daysInactive = elapsed / 1 days;

        return ReputationMath.applyDecay(rawScore, daysInactive);
    }

    /// @dev Recompute the aggregate score from all metric values
    function _recomputeScore(bytes32 fingerprint) internal {
        scores[fingerprint] = ReputationMath.computeScore(
            metricValues[fingerprint][0], // taskSuccess
            metricValues[fingerprint][1], // interactionVolume
            metricValues[fingerprint][2], // trustGraphScore
            metricValues[fingerprint][3], // ageFactor
            metricValues[fingerprint][4], // kycLevel
            metricValues[fingerprint][5] // fraudAbsence
        );
    }
}
