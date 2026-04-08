// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

library Constants {
    uint8 constant STATE_ACTIVE = 0;
    uint8 constant STATE_INACTIVE = 1;
    uint8 constant STATE_SUSPENDED = 2;
    uint8 constant STATE_DEAD = 3;

    uint256 constant MAX_SCORE = 1000;
    uint256 constant MIN_SCORE = 0;
    uint256 constant DECAY_LAMBDA_SCALED = 10; // 0.01 * 1000
    uint256 constant DECAY_PRECISION = 1000;

    uint256 constant DISPUTE_REVIEW_PERIOD = 72 hours;
    uint256 constant APPEAL_WINDOW = 7 days;
    uint256 constant DEFAULT_INACTIVITY_THRESHOLD = 90 days;

    bytes32 constant REGISTRY_ROLE = keccak256("REGISTRY_ROLE");
    bytes32 constant KEEPER_ROLE = keccak256("KEEPER_ROLE");
    bytes32 constant ORACLE_ROLE = keccak256("ORACLE_ROLE");
    bytes32 constant GOVERNANCE_ROLE = keccak256("GOVERNANCE_ROLE");
    bytes32 constant GUARDIAN_ROLE = keccak256("GUARDIAN_ROLE");
}
