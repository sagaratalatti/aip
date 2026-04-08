// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

library Events {
    event AgentCreated(
        bytes32 indexed fingerprint, address indexed owner, string ownerDID, address tbaAddress, uint256 tokenId
    );
    event AgentMetadataUpdated(bytes32 indexed fingerprint, string newURI);
    event StateChanged(bytes32 indexed fingerprint, uint8 from, uint8 to, string reason);
    event DisputeFiled(bytes32 indexed fingerprint, address indexed filer, string evidenceURI);
    event DisputeResolved(bytes32 indexed fingerprint, bool sustained);
    event ScoreUpdated(bytes32 indexed fingerprint, uint256 newScore, uint256 metricId);
    event AgentInteraction(
        bytes32 indexed fromAgent, bytes32 indexed toAgent, bytes32 interactionHash, uint256 timestamp
    );
    event AgentAuthentication(bytes32 indexed agent, string serviceDID, string scope, uint256 timestamp);
    event AgentSpawned(bytes32 indexed parentAgent, bytes32 indexed childAgent, bytes32 configHash, uint256 timestamp);
}
