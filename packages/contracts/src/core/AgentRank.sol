// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {EnumerableSet} from "@openzeppelin/contracts/utils/structs/EnumerableSet.sol";
import {IERC721} from "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import {IAgentRank} from "../interfaces/IAgentRank.sol";
import {IAgentIdentity} from "../interfaces/IAgentIdentity.sol";
import {ReputationMath} from "../libraries/ReputationMath.sol";
import {Constants} from "../utils/Constants.sol";
import {Errors} from "../utils/Errors.sol";
import {Events} from "../utils/Events.sol";

/// @title AgentRank
/// @notice PageRank-inspired trust score via endorsement graph with oracle-committed ranks
contract AgentRank is IAgentRank, AccessControl {
    using EnumerableSet for EnumerableSet.Bytes32Set;

    IAgentIdentity public immutable agentIdentity;
    address public immutable agentRegistry;

    /// @notice Outgoing endorsements per agent
    mapping(bytes32 => EnumerableSet.Bytes32Set) private _endorsements;

    /// @notice Incoming endorsement count per agent
    mapping(bytes32 => uint256) public incomingEndorsementCount;

    /// @notice Oracle-committed rank scores (0-1000)
    mapping(bytes32 => uint256) public rankScores;

    /// @notice Current rank epoch
    uint256 public currentEpoch;

    /// @notice Timestamp of last oracle rank commit
    uint256 public lastRankTimestamp;

    /// @notice Maximum outgoing endorsements per agent
    uint256 public maxEndorsements;

    constructor(address _agentIdentity, address _agentRegistry) {
        if (_agentIdentity == address(0) || _agentRegistry == address(0)) {
            revert Errors.ZeroAddress();
        }

        agentIdentity = IAgentIdentity(_agentIdentity);
        agentRegistry = _agentRegistry;
        maxEndorsements = Constants.DEFAULT_MAX_ENDORSEMENTS;

        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
    }

    // --- Endorsement Management ---

    /// @inheritdoc IAgentRank
    function endorse(bytes32 fromFingerprint, bytes32 toFingerprint) external {
        if (fromFingerprint == toFingerprint) revert Errors.SelfEndorsement(fromFingerprint);

        _requireOwner(fromFingerprint);
        _requireActive(fromFingerprint);
        _requireActive(toFingerprint);

        if (_endorsements[fromFingerprint].contains(toFingerprint)) {
            revert Errors.AlreadyEndorsed(fromFingerprint, toFingerprint);
        }
        if (_endorsements[fromFingerprint].length() >= maxEndorsements) {
            revert Errors.MaxEndorsementsReached(fromFingerprint, maxEndorsements);
        }

        _endorsements[fromFingerprint].add(toFingerprint);
        incomingEndorsementCount[toFingerprint]++;

        emit Events.Endorsed(fromFingerprint, toFingerprint);
    }

    /// @inheritdoc IAgentRank
    function revokeEndorsement(bytes32 fromFingerprint, bytes32 toFingerprint) external {
        _requireOwner(fromFingerprint);

        if (!_endorsements[fromFingerprint].contains(toFingerprint)) {
            revert Errors.NotEndorsed(fromFingerprint, toFingerprint);
        }

        _endorsements[fromFingerprint].remove(toFingerprint);
        incomingEndorsementCount[toFingerprint]--;

        emit Events.EndorsementRevoked(fromFingerprint, toFingerprint);
    }

    // --- Read Endorsement Graph ---

    /// @inheritdoc IAgentRank
    function getEndorsements(bytes32 fingerprint) external view returns (bytes32[] memory) {
        return _endorsements[fingerprint].values();
    }

    /// @inheritdoc IAgentRank
    function getIncomingEndorsementCount(bytes32 fingerprint) external view returns (uint256) {
        return incomingEndorsementCount[fingerprint];
    }

    /// @inheritdoc IAgentRank
    function hasEndorsed(bytes32 from, bytes32 to) external view returns (bool) {
        return _endorsements[from].contains(to);
    }

    // --- Rank Scores ---

    /// @inheritdoc IAgentRank
    function getRank(bytes32 fingerprint) external view returns (uint256) {
        return rankScores[fingerprint];
    }

    /// @inheritdoc IAgentRank
    function getDecayedRank(bytes32 fingerprint) external view returns (uint256) {
        uint256 rawRank = rankScores[fingerprint];
        if (rawRank == 0 || lastRankTimestamp == 0) return 0;

        uint256 elapsed = block.timestamp - lastRankTimestamp;
        uint256 daysInactive = elapsed / 1 days;

        return ReputationMath.applyDecay(rawRank, daysInactive);
    }

    /// @inheritdoc IAgentRank
    function getEpoch() external view returns (uint256) {
        return currentEpoch;
    }

    // --- Oracle Commit ---

    /// @inheritdoc IAgentRank
    function batchUpdateRanks(bytes32[] calldata fingerprints, uint256[] calldata ranks, uint256 epoch)
        external
        onlyRole(Constants.ORACLE_ROLE)
    {
        if (epoch <= currentEpoch) revert Errors.StaleEpoch(epoch, currentEpoch);

        uint256 len = fingerprints.length;
        if (len != ranks.length) revert Errors.ArrayLengthMismatch();

        for (uint256 i = 0; i < len;) {
            if (ranks[i] > Constants.MAX_SCORE) revert Errors.ScoreOutOfRange(ranks[i]);

            rankScores[fingerprints[i]] = ranks[i];
            emit Events.RankUpdated(fingerprints[i], ranks[i], epoch);

            unchecked { ++i; }
        }

        currentEpoch = epoch;
        lastRankTimestamp = block.timestamp;
    }

    // --- Governance ---

    /// @inheritdoc IAgentRank
    function setMaxEndorsements(uint256 newMax) external onlyRole(Constants.GOVERNANCE_ROLE) {
        if (newMax == 0) revert Errors.InvalidMaxEndorsements();
        uint256 oldMax = maxEndorsements;
        maxEndorsements = newMax;
        emit Events.MaxEndorsementsUpdated(oldMax, newMax);
    }

    // --- Internal ---

    function _requireOwner(bytes32 fingerprint) internal view {
        uint256 tokenId = uint256(fingerprint);
        try IERC721(agentRegistry).ownerOf(tokenId) returns (address owner) {
            if (owner != msg.sender) revert Errors.NotAgentOwner(fingerprint, msg.sender);
        } catch {
            revert Errors.AgentNotFound(fingerprint);
        }
    }

    function _requireActive(bytes32 fingerprint) internal view {
        (bool exists, IAgentIdentity.AgentData memory data) = agentIdentity.verifyFingerprint(fingerprint);
        if (!exists) revert Errors.AgentNotFound(fingerprint);
        if (data.state != Constants.STATE_ACTIVE) revert Errors.AgentNotActive(fingerprint);
    }
}
